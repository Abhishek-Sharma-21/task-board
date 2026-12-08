import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { appConfig } from '../config/app.config.js';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: appConfig.databaseUrl,
      autoLoadEntities: true,
      synchronize: appConfig.dbSynchronize,
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
