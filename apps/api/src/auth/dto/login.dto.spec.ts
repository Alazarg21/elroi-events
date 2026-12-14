import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto.js';

describe('LoginDto', () => {
  it('normalizes email and accepts a valid password', async () => {
    const dto = plainToInstance(LoginDto, {
      email: ' PERSON@EXAMPLE.COM ',
      password: 'secure-password',
    });

    expect(dto.email).toBe('person@example.com');
    expect(await validate(dto)).toHaveLength(0);
  });

  it('normalizes Ethiopian local phone numbers', async () => {
    const dto = plainToInstance(LoginDto, {
      phone: '(091) 234-5678',
      password: 'secure-password',
    });

    expect(dto.phone).toBe('0912345678');
    expect(await validate(dto)).toHaveLength(0);
  });
});
