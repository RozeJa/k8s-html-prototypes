import { Module } from '@nestjs/common';
import { EmailNotifier } from './email-notifier';
import { SlackNotifier } from './slack-notifier';

@Module({ providers: [EmailNotifier, SlackNotifier], exports: [EmailNotifier, SlackNotifier] })
export class NotificationsModule {}
