/**
 * Validation Utilities
 * Input validation for links and images
 * Based on SRS FR-002 (Link Processing) and FR-001.3 (Image Reception)
 */

import axios from 'axios';
import config from '../config';
import {
  createInvalidLinkError,
  createNoLinkError,
  createInvalidImageFormatError,
  createImageTooLargeError,
  createImageTooSmallError,
} from './errors';
import { ApplicationError, TelegramImage } from '../types';

/**
 * Extract Shopee link from text
 * FR-002.1: Link Extraction
 */
export function extractShopeeLink(text: string): string | null {
  // Regex pattern for Shopee Thailand links
  const shopeeRegex = /(https?:\/\/)?(www\.)?shopee\.co\.th\/[^\s]+/gi;
  const matches = text.match(shopeeRegex);

  if (!matches || matches.length === 0) {
    return null;
  }

  // Return first match with https protocol
  let link = matches[0];
  if (!link.startsWith('http')) {
    link = 'https://' + link;
  }

  return link;
}

/**
 * Validate Shopee link
 * FR-002.2: Link Validation
 *
 * Validation Checks:
 * - Domain must be shopee.co.th
 * - URL must be accessible (HTTP status 200-299)
 * - Must contain product identifier
 */
export async function validateShopeeLink(link: string): Promise<ApplicationError | null> {
  try {
    // Parse URL
    const url = new URL(link);

    // Check domain
    if (!url.hostname.includes('shopee.co.th')) {
      return createInvalidLinkError();
    }

    // Check if URL is accessible (with timeout)
    try {
      const response = await axios.head(link, {
        timeout: 5000,
        maxRedirects: 5,
        validateStatus: (status) => status >= 200 && status < 400,
      });

      if (response.status < 200 || response.status >= 400) {
        return createInvalidLinkError();
      }
    } catch (error: any) {
      // If HEAD fails, try GET with a short timeout
      try {
        await axios.get(link, {
          timeout: 5000,
          maxRedirects: 5,
          validateStatus: (status) => status >= 200 && status < 400,
        });
      } catch {
        return createInvalidLinkError();
      }
    }

    return null; // Valid
  } catch (error) {
    return createInvalidLinkError();
  }
}

/**
 * Validate Shopee link (simple version without HTTP check)
 * Faster validation for MVP
 */
export function validateShopeeLinkSimple(link: string): ApplicationError | null {
  try {
    const url = new URL(link);

    // Check domain
    if (!url.hostname.includes('shopee.co.th')) {
      return createInvalidLinkError();
    }

    // Check if path contains product-like pattern
    // Shopee URLs typically have patterns like /product/ or /-i.
    if (!url.pathname.includes('/product/') && !url.pathname.includes('/-i.')) {
      return createInvalidLinkError();
    }

    return null; // Valid
  } catch (error) {
    return createInvalidLinkError();
  }
}

/**
 * Preserve affiliate parameters
 * FR-002.3: Parameter Preservation
 */
export function cleanShopeeLink(link: string): string {
  try {
    const url = new URL(link);

    // Protected parameters to keep
    const protectedParams = [
      'af_siteid',
      'af_click_lookback',
      'pid',
      'c',
      'af_sub1',
      'af_sub2',
      'af_sub3',
      'af_sub4',
      'af_sub5',
    ];

    // Remove unwanted tracking parameters
    const paramsToRemove = ['utm_source', 'utm_medium', 'utm_campaign', 'fbclid', 'gclid'];

    paramsToRemove.forEach((param) => {
      url.searchParams.delete(param);
    });

    return url.toString();
  } catch (error) {
    return link; // Return original if parsing fails
  }
}

/**
 * Validate image
 * FR-001.3: Image Reception
 *
 * Validation:
 * - File format: JPG, PNG, WEBP
 * - File size: < 10MB (configurable)
 * - Dimensions: > 800x800px (configurable)
 */
export function validateImage(image: TelegramImage): ApplicationError | null {
  // Check file format
  const validFormats = ['image/jpeg', 'image/png', 'image/webp'];
  if (!validFormats.includes(image.mime_type)) {
    return createInvalidImageFormatError(image.mime_type);
  }

  // Check file size (convert bytes to MB)
  const sizeMB = image.file_size / (1024 * 1024);
  if (sizeMB > config.fileLimits.maxImageSizeMB) {
    return createImageTooLargeError(sizeMB, config.fileLimits.maxImageSizeMB);
  }

  // Check dimensions
  const minRes = config.fileLimits.minImageResolution;
  if (image.width < minRes || image.height < minRes) {
    return createImageTooSmallError(image.width, image.height, minRes);
  }

  return null; // Valid
}

/**
 * Validate input data
 * Combines link and image validation
 */
export interface ValidationResult {
  valid: boolean;
  shopeeLink?: string;
  error?: ApplicationError;
}

export async function validateInput(
  text: string,
  image?: TelegramImage
): Promise<ValidationResult> {
  // Extract Shopee link
  const shopeeLink = extractShopeeLink(text);
  if (!shopeeLink) {
    return {
      valid: false,
      error: createNoLinkError(),
    };
  }

  // Validate link (simple version for speed)
  const linkError = validateShopeeLinkSimple(shopeeLink);
  if (linkError) {
    return {
      valid: false,
      error: linkError,
    };
  }

  // Validate image if provided
  if (image) {
    const imageError = validateImage(image);
    if (imageError) {
      return {
        valid: false,
        error: imageError,
      };
    }
  }

  return {
    valid: true,
    shopeeLink: cleanShopeeLink(shopeeLink),
  };
}
