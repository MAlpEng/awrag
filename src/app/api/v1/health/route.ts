import { NextResponse } from 'next/server';
import type { APIResponse } from '@/types';

export async function GET() {
  try {
    const response: APIResponse<{
      status: string;
      timestamp: string;
      service: string;
      version: string;
    }> = {
      success: true,
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'ragbox-api',
        version: 'v1'
      }
    };

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    const errorResponse: APIResponse = {
      success: false,
      error: 'Health check failed',
      message: String(error)
    };

    return NextResponse.json(errorResponse, { status: 500 });
  }
}