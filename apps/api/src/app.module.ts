import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { ProfileModule } from './profile/profile.module';
import { PostsModule } from './posts/posts.module';
import { MediaModule } from './media/media.module';
import { SocialModule } from './social/social.module';
import { ModerationModule } from './moderation/moderation.module';
import { CommunitiesModule } from './communities/communities.module';
import { DiscoveryModule } from './discovery/discovery.module';
import { CreatorStudioModule } from './creator-studio/creator-studio.module';
import { WalletModule } from './wallet/wallet.module';
import { MessagingModule } from './messaging/messaging.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { AgeAssuranceModule } from './age-assurance/age-assurance.module';
import { AdminAnalyticsModule } from './admin-analytics/admin-analytics.module';
import { AdminAccessModule } from './admin-access/admin-access.module';
import { MembershipsModule } from './memberships/memberships.module';

function validateEnvironment(config: Record<string, unknown>) {
  const access = String(config.JWT_ACCESS_SECRET ?? '');
  const refresh = String(config.JWT_REFRESH_SECRET ?? '');
  if (access.length < 32 || refresh.length < 32 || access === refresh) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different random secrets of at least 32 characters');
  }
  return config;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env', validate: validateEnvironment }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    ProfileModule,
    PostsModule,
    MediaModule,
    SocialModule,
    ModerationModule,
    CommunitiesModule,
    DiscoveryModule,
    CreatorStudioModule,
    WalletModule,
    MessagingModule,
    MarketplaceModule,
    AgeAssuranceModule,
    AdminAnalyticsModule,
    AdminAccessModule,
    MembershipsModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
