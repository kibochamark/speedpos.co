// @nestjs/schedule@12 is also ESM-only (see nestjs-config-shim.js for why
// that's a problem under Jest/CommonJS). Tests never need real cron
// scheduling to run - CartExpiryScheduler's own logic is exercised
// directly elsewhere, not via a live timer - so @Cron is a harmless no-op
// decorator here and ScheduleModule.forRoot() registers nothing.
function Cron() {
  return function () {};
}

const CronExpression = {
  EVERY_MINUTE: '* * * * *',
};

class ScheduleModule {
  static forRoot() {
    return { module: ScheduleModule };
  }
}

module.exports = { Cron, CronExpression, ScheduleModule };
