import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Utility functions needed by existing components
export function formatBytes(bytes: number, decimals = 2): string {
  if (!+bytes) return '0 Bytes'

  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']

  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

export function formatDate(date: string | Date): string {
  const d = new Date(date)
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

export function validateFileUpload(file: File): { isValid: boolean; error?: string } {
  const maxSize = 50 * 1024 * 1024 // 50MB
  const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'text/markdown', 'text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']

  if (file.size > maxSize) {
    return { isValid: false, error: `File size must be less than ${formatBytes(maxSize)}` }
  }

  if (!allowedTypes.includes(file.type)) {
    return { isValid: false, error: 'File type not supported. Please upload PDF, Word, Excel, CSV, or text files.' }
  }

  return { isValid: true }
}

export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return `${(num / 1000000).toFixed(1)}M`
  }
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`
  }
  return num.toString()
}

export function formatSubscriptionStatus(status: string): string {
  const statusMap: Record<string, string> = {
    free: 'Free',
    on_trial: 'On Trial',
    active: 'Active',
    paused: 'Paused',
    past_due: 'Past Due',
    unpaid: 'Unpaid',
    cancelled: 'Cancelled',
    expired: 'Expired',
  };

  return statusMap[status] || status;
}
