import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { LoginDto } from './dto/login.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { EmailService } from '../email/email.service.js';

type RefreshTokenPayload = {
  sub: string;
  sid: string;
  type: 'refresh';
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email?.trim().toLowerCase();
    const phone = dto.phone?.replace(/[()\s-]/g, '');

    if (!email && !phone) {
      throw new BadRequestException(
        'Please provide an email address or phone number.',
      );
    }

    if (email) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (existingEmail) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
    }

    if (phone) {
      const existingPhone = await this.prisma.user.findUnique({
        where: { phone },
        select: { id: true },
      });

      if (existingPhone) {
        throw new ConflictException(
          'An account with this phone number already exists.',
        );
      }
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    try {
      const user = await this.prisma.user.create({
        data: {
          ...(email ? { email } : {}),
          ...(phone ? { phone } : {}),
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName || null,
          language: dto.language ?? 'EN',
          roles: {
            create: {
              role: 'CUSTOMER',
            },
          },
        },
        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
          language: true,
          status: true,
          roles: {
            select: {
              role: true,
            },
          },
          createdAt: true,
        },
      });

      return {
        message: 'Registration successful.',
        user,
      };
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email or phone number already exists.',
        );
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email?.trim().toLowerCase();
    const phone = dto.phone?.replace(/[()\s-]/g, '');

    if ((!email && !phone) || (email && phone)) {
      throw new BadRequestException(
        'Provide either an email address or a phone number.',
      );
    }

    const user = await this.prisma.user.findFirst({
      where: email ? { email } : { phone },
      select: {
        id: true,
        email: true,
        phone: true,
        passwordHash: true,
        firstName: true,
        lastName: true,
        language: true,
        status: true,
        roles: {
          select: {
            role: true,
          },
        },
        organizerMemberships: {
          where: { status: 'ACTIVE' },
          select: {
            role: true,
            status: true,
            organizer: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid login credentials.');
    }

    const passwordValid = await argon2.verify(
      user.passwordHash,
      dto.password,
    );

    if (!passwordValid) {
      throw new UnauthorizedException('Invalid login credentials.');
    }

    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException('This account is not active.');
    }

    const refreshSecret = process.env.JWT_REFRESH_SECRET;

    if (!refreshSecret) {
      throw new Error('JWT_REFRESH_SECRET is not configured.');
    }

    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const payload = {
      sub: user.id,
      sid: sessionId,
      roles: user.roles.map((item) => item.role),
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload),
      this.jwtService.signAsync(
        {
          sub: user.id,
          sid: sessionId,
          type: 'refresh',
        },
        {
          secret: refreshSecret,
          expiresIn: 7 * 24 * 60 * 60,
        },
      ),
    ]);

    const refreshTokenHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    await this.prisma.session.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash,
        expiresAt,
      },
    });

    return {
      message: 'Login successful.',
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        firstName: user.firstName,
        lastName: user.lastName,
        language: user.language,
        status: user.status,
        roles: user.roles.map((item) => item.role),
        organizerMemberships: user.organizerMemberships,
      },
    };
  }

  private async verifyRefreshToken(
    token: string,
  ): Promise<RefreshTokenPayload> {
    const secret = process.env.JWT_REFRESH_SECRET;

    if (!secret) {
      throw new Error('JWT_REFRESH_SECRET is not configured.');
    }

    try {
      const payload =
        await this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
          secret,
        });

      if (
        payload.type !== 'refresh' ||
        typeof payload.sub !== 'string' ||
        typeof payload.sid !== 'string'
      ) {
        throw new UnauthorizedException('Invalid refresh token.');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }
  }

  async refresh(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const now = new Date();

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      select: {
        id: true,
        userId: true,
        refreshTokenHash: true,
        expiresAt: true,
        revokedAt: true,
        user: {
          select: {
            id: true,
            status: true,
            roles: {
              select: { role: true },
            },
          },
        },
      },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt ||
      session.expiresAt <= now ||
      session.user.status !== 'ACTIVE'
    ) {
      throw new UnauthorizedException('Session is invalid or expired.');
    }

    const submittedHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    if (submittedHash !== session.refreshTokenHash) {
      throw new UnauthorizedException(
        'Refresh token has already been used or replaced.',
      );
    }

    const newExpiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const newPayload = {
      sub: session.user.id,
      sid: session.id,
      roles: session.user.roles.map((item) => item.role),
    };

    const [accessToken, newRefreshToken] = await Promise.all([
      this.jwtService.signAsync(newPayload),
      this.jwtService.signAsync(
        {
          sub: session.user.id,
          sid: session.id,
          type: 'refresh',
        },
        {
          secret: process.env.JWT_REFRESH_SECRET,
          expiresIn: 7 * 24 * 60 * 60,
        },
      ),
    ]);

    const newRefreshTokenHash = createHash('sha256')
      .update(newRefreshToken)
      .digest('hex');

    const updateResult = await this.prisma.session.updateMany({
      where: {
        id: session.id,
        userId: session.userId,
        refreshTokenHash: submittedHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        expiresAt: newExpiresAt,
      },
    });

    if (updateResult.count !== 1) {
      throw new UnauthorizedException(
        'Refresh token has already been used or replaced.',
      );
    }

    return {
      message: 'Token refreshed successfully.',
      accessToken,
      refreshToken: newRefreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }

  async logout(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const refreshTokenHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');
    const now = new Date();

    const result = await this.prisma.session.updateMany({
      where: {
        id: payload.sid,
        userId: payload.sub,
        refreshTokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        revokedAt: now,
      },
    });

    if (result.count !== 1) {
      throw new UnauthorizedException(
        'Session is invalid, expired, or already revoked.',
      );
    }

    return { message: 'Logout successful.' };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();

    const genericResponse = {
      message:
        'If an account with that email exists, password reset instructions will be sent.',
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        status: true,
      },
    });

    if (!user || !user.email || !user.passwordHash || user.status !== 'ACTIVE') {
      return genericResponse;
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const now = new Date();

    await this.prisma.passwordResetToken.deleteMany({
      where: {
        userId: user.id,
        usedAt: null,
      },
    });

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
      },
    });

    const frontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');

    if (!frontendUrl) {
      await this.prisma.passwordResetToken.deleteMany({
        where: { tokenHash },
      });
      return genericResponse;
    }

    const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const sent = await this.emailService.sendPasswordResetEmail(
      user.email,
      resetUrl,
    );

    if (!sent) {
      await this.prisma.passwordResetToken.deleteMany({
        where: { tokenHash },
      });
    }

    return genericResponse;
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = createHash('sha256')
      .update(dto.token)
      .digest('hex');

    const now = new Date();

    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        user: {
          select: {
            status: true,
          },
        },
      },
    });

    if (
      !resetRecord ||
      resetRecord.usedAt ||
      resetRecord.expiresAt <= now ||
      resetRecord.user.status !== 'ACTIVE'
    ) {
      throw new UnauthorizedException(
        'Invalid or expired password reset token.',
      );
    }

    const passwordHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
    });

    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: resetRecord.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          usedAt: now,
        },
      });

      if (consumed.count !== 1) {
        throw new UnauthorizedException(
          'Invalid or expired password reset token.',
        );
      }

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash },
      });

      await tx.session.updateMany({
        where: {
          userId: resetRecord.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      await tx.passwordResetToken.updateMany({
        where: {
          userId: resetRecord.userId,
          usedAt: null,
        },
        data: {
          usedAt: now,
        },
      });
    });

    return {
      message: 'Password reset successful. Please log in with your new password.',
    };
  }
  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const data: {
      firstName?: string;
      lastName?: string | null;
      phone?: string | null;
      language?: 'EN' | 'AM' | 'TI';
    } = {};

    if (dto.firstName !== undefined) {
      data.firstName = dto.firstName.trim();
    }

    if (dto.lastName !== undefined) {
      data.lastName = dto.lastName?.trim() || null;
    }

    if (dto.phone !== undefined) {
      data.phone = dto.phone
        ? dto.phone.replace(/[()\s-]/g, '')
        : null;

      if (data.phone) {
        const existingPhone = await this.prisma.user.findUnique({
          where: { phone: data.phone },
          select: { id: true },
        });

        if (existingPhone && existingPhone.id !== userId) {
          throw new ConflictException(
            'An account with this phone number already exists.',
          );
        }
      }
    }

    if (dto.language !== undefined) {
      data.language = dto.language;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'Provide at least one profile field to update.',
      );
    }

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data,
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this phone number already exists.',
        );
      }

      throw error;
    }

    return this.getProfile(userId);
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        language: true,
        status: true,
        roles: {
          select: {
            role: true,
          },
        },
        organizerMemberships: {
          where: { status: 'ACTIVE' },
          select: {
            role: true,
            status: true,
            organizer: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
        },
        createdAt: true,
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('User account is unavailable.');
    }

    return {
      user: {
        ...user,
        roles: user.roles.map((item) => item.role),
      },
    };
  }
}
