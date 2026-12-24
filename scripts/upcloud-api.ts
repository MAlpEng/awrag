/**
 * UpCloud API Client for GPU Server Control
 * Task #382 - 2026-01-19
 *
 * Thin wrapper around UpCloud REST API v1.3 for server lifecycle management.
 * Handles server start, stop, and status checks with proper error handling.
 *
 * API Documentation: https://developers.upcloud.com/1.3/8-servers/
 */

import axios, { AxiosError, type AxiosInstance } from 'axios';

// UpCloud API configuration
const UPCLOUD_API_BASE = 'https://api.upcloud.com/1.3';

/**
 * Konfiguration wird erst beim ersten echten Aufruf geprueft, nicht beim Import.
 *
 * Grund (Karte t_16ad561c): `scripts/gpu-controller.ts` entscheidet mit
 * GPU_ENABLED, ob es auf diesem Host ueberhaupt eine GPU gibt, und muss VOR dem
 * ersten UpCloud-Aufruf aussteigen. Eine Pruefung mit `process.exit` auf
 * Modulebene feuert aber schon beim Import - also bevor der Schalter geprueft
 * ist und bevor dotenv die `.env.production.local` gelesen hat. Ohne GPU ist
 * fehlende Konfiguration hier also kein Fehler, sondern der Normalfall.
 *
 * Fehlende Zugangsdaten werfen deshalb erst dann, wenn wirklich ein Request
 * gebaut wird.
 */
function getUpcloud(): { client: AxiosInstance; uuid: string } {
  const token = process.env.UPCLOUD_API_TOKEN;
  const uuid = process.env.UPCLOUD_GPU_SERVER_UUID;

  if (!token) {
    throw new Error(
      'UpCloud is not configured: UPCLOUD_API_TOKEN missing (UpCloud Control Panel → Account → API)'
    );
  }

  if (!uuid) {
    throw new Error('UpCloud is not configured: UPCLOUD_GPU_SERVER_UUID missing');
  }

  return {
    client: axios.create({
      baseURL: UPCLOUD_API_BASE,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000, // 30 seconds
    }),
    uuid,
  };
}

/**
 * Server status from UpCloud API
 */
export type ServerStatus = 'started' | 'stopped' | 'maintenance' | 'error';

/**
 * Server state response from UpCloud API
 */
interface ServerStateResponse {
  server: {
    uuid: string;
    hostname: string;
    state: ServerStatus;
    title: string;
  };
}

/**
 * Get current GPU server status from UpCloud
 * @returns Server status
 */
export async function getServerStatus(): Promise<ServerStatus> {
  try {
    const { client, uuid } = getUpcloud();
    const response = await client.get<ServerStateResponse>(
      `/server/${uuid}`
    );
    return response.data.server.state;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;
      if (axiosError.response?.status === 401) {
        throw new Error('UpCloud API authentication failed - check credentials');
      }
      throw new Error(`UpCloud API error: ${axiosError.message}`);
    }
    throw error;
  }
}

/**
 * Start GPU server via UpCloud API
 * Uses fire-and-forget pattern - sends start request without waiting for HTTP response
 * Use waitForServerReady() to verify server actually started (polling is source of truth)
 */
export async function startGpuServer(): Promise<void> {
  const { client, uuid } = getUpcloud();
  console.log(`🚀 Starting GPU server (UUID: ${uuid})...`);

  // Check if server is already started to avoid unnecessary API call
  const currentStatus = await getServerStatus();
  if (currentStatus === 'started' || currentStatus === 'maintenance') {
    console.log('   Server already started or starting');
    return;
  }

  // Fire-and-forget: Send start request without waiting for HTTP response
  // UpCloud API is async - response can take 30-60+ seconds even though server starts immediately
  // Let waitForServerReady() polling verify success (single source of truth)
  client.post(`/server/${uuid}/start`)
    .catch((error) => {
      // Only throw on authentication failures - ignore timeouts/network errors
      // Polling will detect if start actually failed
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        if (axiosError.response?.status === 401) {
          throw new Error('UpCloud API authentication failed - check credentials');
        }
        // Timeout or network errors: log but don't throw
        // Polling will be the source of truth for success/failure
        console.log('   Start request sent (HTTP response pending)');
      }
    });

  console.log('   UpCloud start request sent (fire-and-forget)');
}

/**
 * Stop GPU server via UpCloud API with graceful shutdown
 * Uses soft stop (ACPI signal) - UpCloud handles timeout internally
 * Fixed: Payload must be wrapped in 'stop_server' object (UpCloud API v1.3 requirement)
 */
export async function stopGpuServer(): Promise<void> {
  try {
    const { client, uuid } = getUpcloud();
    console.log(`🛑 Stopping GPU server (UUID: ${uuid})...`);

    await client.post(`/server/${uuid}/stop`, {
      stop_server: {
        stop_type: 'soft', // Send ACPI shutdown signal (graceful)
      },
    });

    console.log('   UpCloud API accepted stop request (soft shutdown)');
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;
      if (axiosError.response?.status === 401) {
        throw new Error('UpCloud API authentication failed - check credentials');
      }
      if (axiosError.response?.status === 400) {
        // Server might already be stopping or stopped
        const status = await getServerStatus();
        if (status === 'stopped') {
          console.log('   Server already stopped');
          return;
        }
      }
      throw new Error(`Failed to stop GPU server: ${axiosError.message}`);
    }
    throw error;
  }
}

/**
 * Wait for server to reach 'started' state
 * Polls every 5 seconds with maximum 3 minute timeout
 * @param maxWaitMs Maximum wait time in milliseconds (default: 3 minutes)
 */
export async function waitForServerReady(maxWaitMs: number = 180000): Promise<void> {
  const startTime = Date.now();
  const pollInterval = 5000; // 5 seconds

  console.log('   Waiting for server to reach "started" state...');

  while (Date.now() - startTime < maxWaitMs) {
    const status = await getServerStatus();

    if (status === 'started') {
      console.log('   ✅ Server is ready');
      return;
    }

    if (status === 'error') {
      throw new Error('Server entered error state during startup');
    }

    // Wait before next poll
    await new Promise(resolve => setTimeout(resolve, pollInterval));
  }

  throw new Error(`Timeout waiting for server to start (${maxWaitMs / 1000}s)`);
}

/**
 * Wait for server to reach 'stopped' state
 * Polls every 5 seconds with maximum 3 minute timeout
 * @param maxWaitMs Maximum wait time in milliseconds (default: 3 minutes)
 */
export async function waitForServerStopped(maxWaitMs: number = 180000): Promise<void> {
  const startTime = Date.now();
  const pollInterval = 5000; // 5 seconds

  console.log('   Waiting for server to reach "stopped" state...');

  while (Date.now() - startTime < maxWaitMs) {
    const status = await getServerStatus();

    if (status === 'stopped') {
      console.log('   ✅ Server is stopped');
      return;
    }

    if (status === 'error') {
      throw new Error('Server entered error state during shutdown');
    }

    // Wait before next poll
    await new Promise(resolve => setTimeout(resolve, pollInterval));
  }

  throw new Error(`Timeout waiting for server to stop (${maxWaitMs / 1000}s)`);
}
