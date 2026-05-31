import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combines and merges class names using clsx and tailwind-merge
 * This is useful for conditionally applying Tailwind CSS classes
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Formats a date to a readable string
 * @param {Date|string} date - The date to format
 * @param {Object} options - Formatting options
 * @returns {string} Formatted date string
 */
export function formatDate(date, options = {}) {
  const defaultOptions = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  };

  const dateToFormat = date instanceof Date ? date : new Date(date);
  return dateToFormat.toLocaleDateString("en-US", {
    ...defaultOptions,
    ...options,
  });
}

/**
 * Formats a price to a readable string with currency symbol
 * @param {number} price - The price to format
 * @param {string} currency - The currency code (default: 'INR')
 * @returns {string} Formatted price string
 */
export function formatPrice(price, currency = "INR") {
  if (typeof price !== "number") {
    return price;
  }

  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
  });

  return formatter.format(price);
}

/**
 * Truncates text to a specific length and adds ellipsis
 * @param {string} text - The text to truncate
 * @param {number} length - Maximum length before truncation
 * @returns {string} Truncated text
 */
export function truncateText(text, length = 100) {
  if (!text || text.length <= length) {
    return text;
  }

  return `${text.substring(0, length)}...`;
}

/**
 * Calculates time elapsed since a given date
 * @param {Date|string} date - The past date
 * @returns {string} Human readable time elapsed
 */
export function timeAgo(date) {
  const dateToCompare = date instanceof Date ? date : new Date(date);
  const now = new Date();
  const seconds = Math.floor((now - dateToCompare) / 1000);

  let interval = seconds / 31536000; // years
  if (interval > 1) {
    return Math.floor(interval) + " years ago";
  }

  interval = seconds / 2592000; // months
  if (interval > 1) {
    return Math.floor(interval) + " months ago";
  }

  interval = seconds / 86400; // days
  if (interval > 1) {
    return Math.floor(interval) + " days ago";
  }

  interval = seconds / 3600; // hours
  if (interval > 1) {
    return Math.floor(interval) + " hours ago";
  }

  interval = seconds / 60; // minutes
  if (interval > 1) {
    return Math.floor(interval) + " minutes ago";
  }

  return "just now";
}

/**
 * Generates initials from a name
 * @param {string} name - The full name
 * @param {number} length - Maximum number of initials
 * @returns {string} Uppercase initials
 */
export function getInitials(name, length = 2) {
  if (!name) return "U";

  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .substring(0, length);
}

/**
 * Debounces a function call
 * @param {Function} func - The function to debounce
 * @param {number} wait - The debounce wait time in milliseconds
 * @returns {Function} Debounced function
 */
export function debounce(func, wait = 300) {
  let timeout;

  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };

    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Creates a random ID
 * @param {number} length - The length of the ID
 * @returns {string} Random alphanumeric ID
 */
export function generateId(length = 8) {
  return Math.random()
    .toString(36)
    .substring(2, 2 + length);
}

export function formatAddress(value, fallback = "Address not available") {
  if (typeof value === "string") return value.trim() || fallback;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : fallback;
  if (!value || typeof value !== "object") return fallback;
  if (typeof value.address === "string" && value.address.trim()) return value.address.trim();
  const lat = value.latitude ?? value.lat;
  const lng = value.longitude ?? value.lng;
  if (lat != null || lng != null) {
    const latText = Number.isFinite(Number(lat)) ? Number(lat).toFixed(4) : lat;
    const lngText = Number.isFinite(Number(lng)) ? Number(lng).toFixed(4) : lng;
    return [latText, lngText].filter(Boolean).join(", ") || fallback;
  }
  return Object.values(value).filter((v) => typeof v === "string" || typeof v === "number").join(", ").trim() || fallback;
}
