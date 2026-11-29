import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '@marketplace/shared-types';
import {
  newsletterSignupResultSchema,
  newsletterSignupSchema,
  newsletterStatusChangeSchema,
  newsletterSubscriberListSchema,
  newsletterSubscriberQuerySchema,
  newsletterSubscriberSchema,
  uuidSchema,
} from '@marketplace/validation';
import {
  CurrentUser,
  Public,
  ReqContext,
  type RequestContext,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import { zodToOpenApi } from '../../common/openapi/zod-openapi';
import { createZodDto } from '../../common/validation/zod-dto';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { NewsletterService } from './newsletter.service';

class SignupDto extends createZodDto(newsletterSignupSchema) {}
class SubscriberQueryDto extends createZodDto(newsletterSubscriberQuerySchema) {}
class StatusDto extends createZodDto(newsletterStatusChangeSchema) {}
function Id() {
  return Param('id', new ZodValidationPipe(uuidSchema));
}

@ApiTags('Storefront')
@Controller({ path: 'storefront', version: '1' })
export class NewsletterSignupController {
  constructor(private readonly newsletter: NewsletterService) {}

  @Post('newsletter')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sign up for the newsletter (same answer if already subscribed)' })
  @ApiOkResponse({ schema: zodToOpenApi(newsletterSignupResultSchema) })
  signUp(@Body() body: SignupDto, @CurrentUser() user: AuthenticatedUser | undefined) {
    return this.newsletter.signUp(body, user);
  }
}

@ApiTags('Marketing')
@Controller({ path: 'newsletter/subscribers', version: '1' })
@RequirePermissions('marketing.manage')
export class NewsletterAdminController {
  constructor(private readonly newsletter: NewsletterService) {}

  @Get()
  @ApiOkResponse({ schema: zodToOpenApi(newsletterSubscriberListSchema) })
  list(@Query() query: SubscriberQueryDto) {
    return this.newsletter.list(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Mark a subscriber unsubscribed (or subscribed again)' })
  @ApiOkResponse({ schema: zodToOpenApi(newsletterSubscriberSchema) })
  setStatus(
    @Id() id: string,
    @Body() body: StatusDto,
    @CurrentUser() user: AuthenticatedUser,
    @ReqContext() context: RequestContext,
  ) {
    return this.newsletter.setStatus(id, body.status, user, context);
  }
}
