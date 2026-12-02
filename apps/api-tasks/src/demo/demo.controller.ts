import { Controller, Post } from '@nestjs/common';
import { DemoService } from './demo.service';

/** Public on purpose: "Try without signing up". The limits are in the service. */
@Controller('demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Post('start')
  start() {
    return this.demo.start();
  }
}
