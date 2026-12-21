import { AuthService } from './auth.service';
import { UserStatus } from '@prisma/client';

describe('AuthService', () => {
  const prisma = {
    user: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
    refreshSession: { create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    emailVerificationToken: { create: jest.fn(), findUnique: jest.fn(), deleteMany: jest.fn() },
    passwordResetToken: { create: jest.fn(), findUnique: jest.fn(), deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const jwt = { signAsync: jest.fn(), verifyAsync: jest.fn(), decode: jest.fn() };
  const config = { get: jest.fn(), getOrThrow: jest.fn() };
  const mail = { sendAccountLink: jest.fn() };
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(prisma as never, jwt as never, config as never, mail as never);
  });

  it('rejects duplicate username or email', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.register({
      username: 'someone', email: 'person@example.com', password: 'a-secure-password', displayName: 'Person',
    })).rejects.toThrow('Username or email is already in use');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('does not issue tokens for an unverified account', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1', username: 'person', email: 'person@example.com',
      passwordHash: '$argon2id$invalid-hash', status: UserStatus.PENDING_VERIFICATION,
    });
    await expect(service.login({ identifier: 'person', password: 'a-secure-password' }))
      .rejects.toThrow();
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });
});
