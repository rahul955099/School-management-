import { type DynamicModule, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuditService } from "./audit/audit.service";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { ENV, type Env } from "./config/env";
import { DatabaseModule } from "./database/database.module";
import { DevLogDelivery, MessageDelivery } from "./delivery/delivery";
import { HealthController } from "./health/health.controller";
import { ProvisioningService } from "./onboarding/provisioning.service";
import { PublicRegistrationController } from "./onboarding/public-registration.controller";
import { PlatformAuthController } from "./platform-auth/platform-auth.controller";
import { PlatformAuthService } from "./platform-auth/platform-auth.service";
import { PlatformController } from "./platform/platform.controller";
import { PlatformService } from "./platform/platform.service";
import { SchoolController } from "./school/school.controller";
import { SchoolService } from "./school/school.service";
import { PasswordService } from "./security/passwords";
import { RateLimiter } from "./security/rate-limit";
import { RedisModule } from "./security/redis";
import { Memberships } from "./sessions/memberships";
import { SecurityGuard } from "./sessions/security.guard";
import { SessionStore } from "./sessions/session.store";

@Module({})
export class AppModule {
  static register(env: Env): DynamicModule {
    const envModule = { module: class EnvModule {}, global: true, providers: [{ provide: ENV, useValue: env }], exports: [ENV] };
    return {
      module: AppModule,
      imports: [envModule, DatabaseModule, RedisModule],
      controllers: [AuthController, PlatformAuthController, PlatformController, PublicRegistrationController, SchoolController, HealthController],
      providers: [
        PasswordService,
        RateLimiter,
        SessionStore,
        Memberships,
        AuditService,
        DevLogDelivery,
        { provide: MessageDelivery, useExisting: DevLogDelivery },
        AuthService,
        PlatformAuthService,
        ProvisioningService,
        PlatformService,
        SchoolService,
        { provide: APP_GUARD, useClass: SecurityGuard },
      ],
    };
  }
}
