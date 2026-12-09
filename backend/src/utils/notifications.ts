import { env } from '../config/env.js';

export async function sendOtpSms(mobileNumber: string, otp: string): Promise<void> {
  if (env.smsProvider === 'console' || env.nodeEnv !== 'production') {
    console.info(`[SMS-OTP][${env.nodeEnv}] To ${mobileNumber}: Your Temple Queue OTP is ${otp} (valid 5 mins)`);
  }
}

export async function sendBookingConfirmationWhatsApp(params: {
  mobileNumber: string;
  templeName: string;
  bookingReference: string;
  tokenNumber: number;
  slotDate: string;
  slotTime: string;
}): Promise<void> {
  const message = `Namaskaram! Temple Spot Booking Confirmed at ${params.templeName}. Token #${params.tokenNumber} | Ref: ${params.bookingReference} | Date: ${params.slotDate} (${params.slotTime}).`;
  if (!env.whatsappWebhookUrl) {
    console.info(`[WHATSAPP-DEMO] To ${params.mobileNumber}: ${message}`);
    return;
  }
  try {
    await fetch(env.whatsappWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: params.mobileNumber, message }),
    });
  } catch (err) {
    console.warn('WhatsApp notification dispatch failed:', err);
  }
}
