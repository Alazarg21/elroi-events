import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from './register.dto.js';

describe('RegisterDto', () => {
  it.each([
    ['0912345678', '0912345678'],
    ['+1 (202) 555-0100', '+12025550100'],
  ])('normalizes valid phone number %s', async (input, expected) => {
    const dto = plainToInstance(RegisterDto, {
      phone: input,
      firstName: '  Hana  ',
      password: 'secure-password',
    });

    expect(dto.phone).toBe(expected);
    expect(dto.firstName).toBe('Hana');
    expect(await validate(dto)).toHaveLength(0);
  });
});
