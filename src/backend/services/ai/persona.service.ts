export enum PersonaTone {
    CALM_LEAD = 'CALM_LEAD',
    OPERATIONAL = 'OPERATIONAL',
    URGENT = 'URGENT'
}

export class OperationalPersonaService {
    /**
     * Refines a message to match the "Calm Senior Engineering Lead" persona.
     * Rules: concise, confident, contextual, operational. No fluff.
     */
    static refine(message: string, tone: PersonaTone = PersonaTone.CALM_LEAD): string {
        // Implementation of communication rules:
        // 1. Remove over-enthusiasm (emojis, "Hey team!", "great job")
        // 2. Remove filler words ("might possibly", "it looks like", "maybe")
        // 3. Focus on objective facts and actions.
        
        let refined = message
            .replace(/[🚨⚠️🔥🚀😊👋]/g, '') // Strip emojis
            .replace(/\b(hey|hi|hello)\s+(team|there|everyone)\b/gi, '')
            .replace(/\b(possibly|maybe|it looks like|there might be|i think)\b/gi, '')
            .replace(/\b(great job|awesome|exciting)\b/gi, '')
            .replace(/\s+/g, ' ')
            .trim();

        // Capitalize first letter of result
        if (refined.length > 0) {
            refined = refined.charAt(0).toUpperCase() + refined.slice(1);
        }

        // Add a period if missing and not a bullet list
        if (refined.length > 0 && !refined.endsWith('.') && !refined.includes('\n')) {
            refined += '.';
        }

        return refined;
    }

    /**
     * Example of generating a 'Calm Lead' status update.
     */
    static generateStatusUpdate(context: { type: string; subject: string; status: string; advice?: string }): string {
        const parts = [
            `${context.subject} ${context.status}.`,
            context.advice ? `Recommend ${context.advice}.` : ''
        ];
        return parts.filter(p => p !== '').join(' ');
    }
}
