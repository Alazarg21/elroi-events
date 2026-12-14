import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
} from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { fileTypeFromBuffer } from 'file-type';
import { randomUUID } from 'node:crypto';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const SIGNED_URL_EXPIRY_SECONDS = 60;
const EXPECTED_BUCKET = 'payment-proofs';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@Injectable()
export class SupabaseStorageService {
  private client: SupabaseClient | null = null;

  private getBucketName(): string {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET;

    if (!bucket || bucket !== EXPECTED_BUCKET) {
      throw new InternalServerErrorException(
        'Supabase storage bucket is not configured correctly.',
      );
    }

    return bucket;
  }

  private getClient(): SupabaseClient {
    if (this.client) {
      return this.client;
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      throw new InternalServerErrorException(
        'Supabase storage credentials are not configured.',
      );
    }

    try {
      const isNewSecretKey = serviceRoleKey.startsWith('sb_secret_');
      const legacyJwt = process.env.SUPABASE_STORAGE_JWT;

      if (isNewSecretKey && !legacyJwt) {
        throw new Error('Legacy storage JWT is not configured.');
      }

      const supabaseFetch: typeof fetch = async (input, init) => {
        const request = new Request(input, init);
        const headers = new Headers(request.headers);

        if (isNewSecretKey) {
          headers.set('Authorization', `Bearer ${legacyJwt}`);
        }

        return fetch(new Request(request, { headers }));
      };

      this.client = createClient(supabaseUrl, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        ...(isNewSecretKey
          ? {
              global: {
                fetch: supabaseFetch,
              },
            }
          : {}),
      });
    } catch {
      throw new InternalServerErrorException(
        'Could not initialize Supabase storage. Check server configuration.',
      );
    }

    return this.client;
  }

  private validateStorageKey(storageKey: string): void {
    if (
      !storageKey ||
      !/^payment-proofs\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(storageKey)
    ) {
      throw new BadRequestException('Invalid storage key.');
    }
  }

  async uploadPaymentProof(
    buffer: Buffer,
  ): Promise<{
    storageKey: string;
    mimeType: string;
    size: number;
  }> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('The uploaded file is empty.');
    }

    if (buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException(
        'The uploaded file must not exceed 5 MB.',
      );
    }

    const detectedType = await fileTypeFromBuffer(buffer);

    if (!detectedType || !ALLOWED_MIME_TYPES.has(detectedType.mime)) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP images are accepted.',
      );
    }

    const storageKey =
      `payment-proofs/${randomUUID()}.${detectedType.ext}`;

    const { error } = await this.getClient()
      .storage
      .from(this.getBucketName())
      .upload(storageKey, buffer, {
        contentType: detectedType.mime,
        cacheControl: '0',
        upsert: false,
      });

    if (error) {
      throw new InternalServerErrorException(
        'Could not upload the payment proof.',
      );
    }

    return {
      storageKey,
      mimeType: detectedType.mime,
      size: buffer.length,
    };
  }

  async createPrivateDownloadUrl(
    storageKey: string,
  ): Promise<string> {
    this.validateStorageKey(storageKey);

    const { data, error } = await this.getClient()
      .storage
      .from(this.getBucketName())
      .createSignedUrl(storageKey, SIGNED_URL_EXPIRY_SECONDS);

    if (error || !data?.signedUrl) {
      throw new InternalServerErrorException(
        'Could not create a private payment-proof download link.',
      );
    }

    return data.signedUrl;
  }

  async deletePrivateObject(storageKey: string): Promise<void> {
    this.validateStorageKey(storageKey);

    const { error } = await this.getClient()
      .storage
      .from(this.getBucketName())
      .remove([storageKey]);

    if (error) {
      throw new InternalServerErrorException(
        'Could not delete the payment proof.',
      );
    }
  }
}
