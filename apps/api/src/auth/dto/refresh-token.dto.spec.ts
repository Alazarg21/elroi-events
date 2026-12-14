import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RefreshTokenDto } from './refresh-token.dto.js';

describe('RefreshTokenDto', () => {
  it('accepts a JWT-shaped refresh token', async () => {
    const dto = plainToInstance(RefreshTokenDto, {
      refreshToken:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwic2lkIjoiMSIsInR5cGUiOiJyZWZyZXNoIn0.signature',
    });

    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects refresh tokens shorter than the minimum length', async () => {
    const dto = plainToInstance(RefreshTokenDto, {
      refreshToken: 'too-short',
    });

    expect(await validate(dto)).not.toHaveLength(0);
  });
});
