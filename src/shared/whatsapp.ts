export const whatsappWebhookPath = '/api/webhooks/whatsapp';

export type WhatsAppConnectionStatus =
  | { available: false }
  | { available: true; configured: boolean; lastReceiptAt: string | null };
