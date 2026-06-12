import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { randomBytes } from 'crypto';

export interface ImageOptimizationOptions {
  quality?: number;
  width?: number;
  height?: number;
  fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
  generateThumbnail?: boolean;
  thumbnailWidth?: number;
}

export interface OptimizedImageResult {
  webpPath: string;
  avifPath?: string;
  jpegPath: string;
  thumbnailPath?: string;
  originalSize: number;
  optimizedSize: number;
  compressionRatio: number;
}

/**
 * Optimizes an image by converting it to WebP, AVIF, and optimized JPEG.
 *
 * IMPORTANT: All Sharp processing is performed inside an isolated temporary
 * directory (os.tmpdir()/<uuid>/) to prevent the "Cannot use same file for
 * input and output" crash that occurs when inputPath and the derived JPEG
 * output path resolve to the same file (e.g. uploads/covers/cover-X.jpg →
 * uploads/covers/cover-X.jpg).  Finished files are atomically renamed into
 * outputDir only after Sharp has released all handles.
 */
export async function optimizeImage(
  inputPath: string,
  outputDir: string,
  options: ImageOptimizationOptions = {}
): Promise<OptimizedImageResult> {
  const {
    quality = 85,
    width,
    height,
    fit = 'inside',
    generateThumbnail = true,
    thumbnailWidth = 300,
  } = options;

  // Unique staging directory — isolates all Sharp I/O from the final location
  const stagingDir = path.join(os.tmpdir(), `imgopt-${randomBytes(8).toString('hex')}`);

  try {
    // Get original file stats
    const stats = await fs.stat(inputPath);
    const originalSize = stats.size;

    const ext = path.extname(inputPath);
    const basename = path.basename(inputPath, ext);

    // Create both staging and output directories
    await fs.mkdir(stagingDir, { recursive: true });
    await fs.mkdir(outputDir, { recursive: true, mode: 0o755 });

    // Load image into a Sharp pipeline
    let pipeline = sharp(inputPath);

    if (width || height) {
      pipeline = pipeline.resize(width, height, { fit });
    }

    // --- Generate WebP (primary format) into staging dir ---
    const stagingWebpPath = path.join(stagingDir, `${basename}.webp`);
    await pipeline.clone().webp({ quality, effort: 6 }).toFile(stagingWebpPath);

    // --- Generate AVIF (next-gen) into staging dir ---
    const stagingAvifPath = path.join(stagingDir, `${basename}.avif`);
    let avifGenerated = false;
    try {
      await pipeline.clone().avif({ quality, effort: 6 }).toFile(stagingAvifPath);
      avifGenerated = true;
    } catch (error) {
      console.warn('[ImageOptimizer] AVIF generation failed (libavif may not be available):', error);
    }

    // --- Generate JPEG fallback into staging dir ---
    const stagingJpegPath = path.join(stagingDir, `${basename}.jpg`);
    await pipeline.clone().jpeg({ quality, mozjpeg: true }).toFile(stagingJpegPath);

    // --- Generate thumbnail (WebP) into staging dir ---
    let stagingThumbPath: string | undefined;
    if (generateThumbnail) {
      stagingThumbPath = path.join(stagingDir, `${basename}_thumb.webp`);
      // Re-open from inputPath (not the pipeline) to avoid stale handle reuse
      await sharp(inputPath)
        .resize(thumbnailWidth, null, { fit: 'inside' })
        .webp({ quality: 80 })
        .toFile(stagingThumbPath);
    }

    // --- Atomically move files from staging → outputDir ---
    const finalWebpPath = path.join(outputDir, `${basename}.webp`);
    const finalAvifPath = path.join(outputDir, `${basename}.avif`);
    const finalJpegPath = path.join(outputDir, `${basename}.jpg`);
    const finalThumbPath = stagingThumbPath
      ? path.join(outputDir, `${basename}_thumb.webp`)
      : undefined;

    await fs.rename(stagingWebpPath, finalWebpPath);
    if (avifGenerated) {
      await fs.rename(stagingAvifPath, finalAvifPath);
    }
    await fs.rename(stagingJpegPath, finalJpegPath);
    if (stagingThumbPath && finalThumbPath) {
      await fs.rename(stagingThumbPath, finalThumbPath);
    }

    // Compression stats
    const webpStats = await fs.stat(finalWebpPath);
    const optimizedSize = webpStats.size;
    const compressionRatio = ((originalSize - optimizedSize) / originalSize) * 100;

    console.log(
      `[ImageOptimizer] Optimized ${basename}: ${originalSize} bytes → ${optimizedSize} bytes (${compressionRatio.toFixed(1)}% reduction)`
    );

    return {
      webpPath: finalWebpPath,
      avifPath: avifGenerated ? finalAvifPath : undefined,
      jpegPath: finalJpegPath,
      thumbnailPath: finalThumbPath,
      originalSize,
      optimizedSize,
      compressionRatio,
    };
  } catch (error) {
    console.error('[ImageOptimizer] Error optimizing image:', error);
    throw new Error(
      `Image optimization failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  } finally {
    // Always clean up the staging directory
    try {
      await fs.rm(stagingDir, { recursive: true, force: true });
    } catch {
      // Non-fatal — OS will reclaim tmpdir on reboot
    }
  }
}

/**
 * Batch optimize multiple images
 */
export async function optimizeImages(
  inputPaths: string[],
  outputDir: string,
  options: ImageOptimizationOptions = {}
): Promise<OptimizedImageResult[]> {
  const results: OptimizedImageResult[] = [];

  for (const inputPath of inputPaths) {
    try {
      const result = await optimizeImage(inputPath, outputDir, options);
      results.push(result);
    } catch (error) {
      console.error(`[ImageOptimizer] Failed to optimize ${inputPath}:`, error);
    }
  }

  return results;
}

/**
 * Convert existing JPEG/PNG to WebP/AVIF without resizing.
 * Also uses a temp staging directory to avoid same-file collisions.
 */
export async function convertToModernFormats(
  inputPath: string,
  outputDir?: string
): Promise<{ webpPath: string; avifPath?: string }> {
  const dir = outputDir || path.dirname(inputPath);
  const basename = path.basename(inputPath, path.extname(inputPath));
  const stagingDir = path.join(os.tmpdir(), `imgconv-${randomBytes(8).toString('hex')}`);

  try {
    await fs.mkdir(stagingDir, { recursive: true });
    await fs.mkdir(dir, { recursive: true, mode: 0o755 });

    const stagingWebpPath = path.join(stagingDir, `${basename}.webp`);
    await sharp(inputPath).webp({ quality: 85, effort: 6 }).toFile(stagingWebpPath);

    let stagingAvifPath: string | undefined;
    let avifGenerated = false;
    try {
      stagingAvifPath = path.join(stagingDir, `${basename}.avif`);
      await sharp(inputPath).avif({ quality: 85, effort: 6 }).toFile(stagingAvifPath);
      avifGenerated = true;
    } catch (error) {
      console.warn('[ImageOptimizer] AVIF conversion skipped:', error);
    }

    const finalWebpPath = path.join(dir, `${basename}.webp`);
    await fs.rename(stagingWebpPath, finalWebpPath);

    let finalAvifPath: string | undefined;
    if (avifGenerated && stagingAvifPath) {
      finalAvifPath = path.join(dir, `${basename}.avif`);
      await fs.rename(stagingAvifPath, finalAvifPath);
    }

    return { webpPath: finalWebpPath, avifPath: finalAvifPath };
  } catch (error) {
    throw error;
  } finally {
    try {
      await fs.rm(stagingDir, { recursive: true, force: true });
    } catch {
      // Non-fatal
    }
  }
}
