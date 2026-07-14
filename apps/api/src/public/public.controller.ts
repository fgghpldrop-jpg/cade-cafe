import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';

import { ApiTags } from '@nestjs/swagger';

import { PublicService } from './public.service';

import { Public } from '../common/decorators/permissions.decorator';

import { publicOrderSchema } from '@cade/shared';



@ApiTags('public')

@Controller('public')

export class PublicController {

  constructor(private publicService: PublicService) {}



  @Get('menu/:slug')

  @Public()

  menu(@Param('slug') slug: string, @Query('outletId') outletId?: string) {

    return this.publicService.menu(slug, outletId);

  }



  @Post('menu/:slug/order')

  @Public()

  createOrder(@Param('slug') slug: string, @Body() body: unknown) {

    return this.publicService.createOrder(slug, publicOrderSchema.parse(body));

  }

}

