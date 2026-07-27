export class TelegramAdapter {
  private botToken: string;
  private chatId: string;

  constructor(botToken: string, chatId: string) {
    this.botToken = botToken;
    this.chatId = chatId;
  }

  async sendMessage(text: string) {
    const response = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: this.chatId,
        text,
        parse_mode: 'HTML'
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Telegram API Error: ${JSON.stringify(error)}`);
    }

    return await response.json();
  }

  async sendAlert(message: string) {
    return await this.sendMessage(`🚨 <b>PRIORITY ALERT</b>\n\n${message}`);
  }

  async sendProjectSummary(projectName: string, summary: string) {
    return await this.sendMessage(`📊 <b>Project Summary: ${projectName}</b>\n\n${summary}`);
  }
}
