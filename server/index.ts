import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupAuth } from "./replitAuth";
import { initializeAdminUser, initializeRoles } from "./storage";
import helmet from "helmet";
import cookieParser from "cookie-parser";

// ⚠️ IMPORTANT: This project must always use a local SQLite database (./data/database.db).
// Login, signup, and admin seeding must always work offline after download/re-upload.
// Any agent working on this project in the future must preserve this setup.
// Do NOT revert to Replit-only authentication or ephemeral storage.

// Define log function locally to avoid top-level vite imports
function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

const app = express();

// SECURITY: Trust proxy headers from the loopback interface only (Nginx on 127.0.0.1).
app.set('trust proxy', 'loopback');

// SECURITY: HTTPS redirect middleware for production
app.use((req: Request, res: Response, next: NextFunction) => {
  if (process.env.NODE_ENV !== 'production') {
    return next();
  }

  const isBehindProxy = !!(
    req.headers['x-forwarded-for'] ||
    req.headers['x-forwarded-proto'] ||
    req.headers['x-real-ip']
  );
  if (isBehindProxy) {
    return next();
  }

  if (!req.secure && req.protocol !== 'https' && req.hostname !== '127.0.0.1' && req.hostname !== 'localhost') {
    const host = req.get('host');
    if (!host || !/^[a-zA-Z0-9.-]+(:\d+)?$/.test(host)) {
      log(`Invalid or missing Host header for HTTPS redirect: ${host}`, 'security');
      return res.status(400).end('Bad Request: Invalid Host header');
    }
    const httpsUrl = `https://${host}${req.url}`;
    log(`Redirecting HTTP to HTTPS: ${req.url}`, 'security');
    return res.redirect(301, httpsUrl);
  }

  next();
});

// PERFORMANCE: Cache headers for static assets
app.use((req, res, next) => {
  if (req.url.match(/\.(css|js|jpg|jpeg|png|gif|ico|woff|woff2|ttf|svg|webp|avif)$/)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
  else if (req.url.match(/\.html$/) || req.url === '/') {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate, stale-while-revalidate=86400');
  }
  else if (req.url.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
  next();
});

// SECURITY FIX: Add comprehensive security headers using Helmet
const isDevelopment = process.env.NODE_ENV !== 'production';

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: [
        "'self'",
        "https://js.stripe.com",
        "https://static.cloudflareinsights.com",
        ...(isDevelopment ? ["'unsafe-inline'", "'unsafe-eval'"] : [])
      ],
      styleSrc: [
        "'self'",
        "https://fonts.googleapis.com",
        "'unsafe-inline'",
      ],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: [
        "'self'", 
        "ws:", 
        "wss:", 
        "https://fonts.googleapis.com", 
        "https://fonts.gstatic.com", 
        "https://*.stripe.com",
      ].filter((x): x is string => Boolean(x)),
      fontSrc: ["'self'", "data:", "https://fonts.googleapis.com", "https://fonts.gstatic.com"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'self'", "https://js.stripe.com", "https://*.stripe.com"],
      workerSrc: ["'self'", "blob:"],
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: false
  },
  frameguard: {
    action: 'sameorigin'
  },
  noSniff: true,
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin'
  }
}));

// Stripe webhook processing
import Stripe from "stripe";
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2025-09-30.clover" } as any)
  : null;

app.post("/api/webhooks/stripe", express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe) {
    return res.status(503).send("Stripe not configured");
  }

  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!sig) {
    return res.status(400).send("No signature");
  }

  let event: Stripe.Event;

  try {
    if (webhookSecret) {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } else {
      event = JSON.parse(req.body.toString());
    }
  } catch (err: any) {
    console.error("Webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    const { storage } = await import("./storage");

    switch (event.type) {
      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        const metadata = paymentIntent.metadata;

        if (metadata.userId && metadata.packageId) {
          const existingPurchase = await storage.getPurchaseByTransactionId(paymentIntent.id);
          if (existingPurchase) {
            console.log(`Payment ${paymentIntent.id} already processed, skipping`);
            return res.json({ received: true, already_processed: true });
          }

          const packages = await storage.getCurrencyPackages(false);
          const currencyPackage = packages.find(p => p.id === metadata.packageId);

          if (!currencyPackage) {
            console.error(`Package ${metadata.packageId} not found`);
            return res.status(400).json({ error: "Package not found" });
          }

          const expectedAmount = Math.round(parseFloat(currencyPackage.priceUSD) * 100);
          if (paymentIntent.amount !== expectedAmount) {
            console.error(`Amount mismatch: expected ${expectedAmount}, got ${paymentIntent.amount}`);
            return res.status(400).json({ error: "Amount mismatch" });
          }

          const currencyAmount = currencyPackage.currencyAmount;
          const bonusPercentage = currencyPackage.bonusPercentage;
          const totalCoins = currencyAmount + Math.floor((currencyAmount * bonusPercentage) / 100);

          const currencyResult = await storage.processCurrencyChange(
            metadata.userId,
            totalCoins,
            'purchase',
            `Purchased ${metadata.packageName}`,
            metadata.packageId
          );

          if (!currencyResult.success) {
            console.error(`Failed to add currency: ${currencyResult.error}`);
            return res.status(500).json({ error: currencyResult.error });
          }

          await storage.createUserPurchase({
            userId: metadata.userId,
            packageId: metadata.packageId,
            amountPaid: (paymentIntent.amount / 100).toFixed(2),
            currencyReceived: totalCoins,
            paymentProvider: 'stripe',
            transactionId: paymentIntent.id,
            status: 'completed',
          });

          console.log(`Payment ${paymentIntent.id} processed for user ${metadata.userId}: +${totalCoins} coins`);
        }
        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = (invoice as any).subscription as string | null;

        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId) as any;
          const userId = subscription.metadata?.userId;
          const packageId = subscription.metadata?.packageId;

          if (userId && packageId) {
            await storage.activateUserSubscription({
              userId,
              packageId,
              stripeCustomerId: subscription.customer as string,
              stripeSubscriptionId: subscription.id,
              currentPeriodStart: new Date((subscription.current_period_start || Date.now() / 1000) * 1000).toISOString(),
              currentPeriodEnd: new Date((subscription.current_period_end || Date.now() / 1000) * 1000).toISOString(),
            });
            console.log(`Subscription activated for user ${userId}`);
          }
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        if (subscription.id) {
          await storage.expireUserSubscription(subscription.id);
          console.log(`Subscription expired: ${subscription.id}`);
        }
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        if (subscription.id) {
          await storage.updateUserSubscriptionStatus(
            subscription.id,
            subscription.status,
            subscription.cancel_at_period_end
          );
          console.log(`Subscription updated: ${subscription.id} → ${subscription.status}`);
        }
        break;
      }
    }

    res.json({ received: true });
  } catch (error: any) {
    console.error("Error processing webhook:", error);
    res.status(500).json({ error: error.message });
  }
});

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }
      log(logLine);
    }
  });

  next();
});

(async () => {
  await setupAuth(app);
  await initializeAdminUser();
  await initializeRoles();
  
  const { storage } = await import("./storage");
  await storage.initializeOwnerRole();
  await storage.initializeAdIntensity();
  
  const { prerenderMiddleware } = await import("./seo-prerender");
  app.use(prerenderMiddleware);
  
  const path = await import("path");
  const { fileURLToPath } = await import("url");
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  
  app.use(express.static(path.join(__dirname, '../public'), {
    maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      if (process.env.NODE_ENV === 'production' && 
          (filePath.endsWith('sitemap.xml') || filePath.endsWith('robots.txt'))) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      } else if (process.env.NODE_ENV !== 'production') {
        res.setHeader('Cache-Control', 'no-store');
      }
    }
  }));
  log('Static asset serving enabled for public directory', 'express');
  
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    if (!res.headersSent) {
      res.status(status).json({ message });
    }
  });

  const appEnv = app.get("env");
  log(`Environment detected: ${appEnv}`, "vite");
  
  if (appEnv === "development") {
    log("Initializing Vite development server...", "vite");
    const { setupVite } = await import("./vite");
    await setupVite(app, server);
    log("Vite development server initialized successfully", "vite");
  } else {
    log("Serving static files (production mode)", "vite");
    const { serveStatic } = await import("./vite");
    serveStatic(app);
  }

  const port = parseInt(process.env.PORT || '5000', 10);
  server.listen(port, "0.0.0.0", () => {
    log(`serving on http://0.0.0.0:${port}`);
  });

  const { wsManager } = await import("./websocket");
  wsManager.initialize(server);
  log("WebSocket server initialized for real-time updates", "websocket");

  const AD_SCHEDULER_INTERVAL = 5 * 60 * 1000;
  log("Starting ad scheduler - running initial schedule update...", "ad-scheduler");
  storage.autoUpdateAdSchedules().catch((error) => {
    console.error("[ad-scheduler] Error in initial schedule update:", error);
  });

  setInterval(async () => {
    try {
      const result = await storage.autoUpdateAdSchedules();
      if (result.activated > 0 || result.deactivated > 0) {
        log(`Schedule update: ${result.activated} activated, ${result.deactivated} deactivated`, "ad-scheduler");
      }
    } catch (error) {
      console.error("[ad-scheduler] Error in scheduled update:", error);
    }
  }, AD_SCHEDULER_INTERVAL);

  log(`Ad scheduler initialized - will run every ${AD_SCHEDULER_INTERVAL / 1000 / 60} minutes`, "ad-scheduler");
})();
