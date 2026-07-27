import { db } from '../../db.js';
import { AdoptionService } from './adoption.service.js';
import { v4 as uuidv4 } from 'uuid';

export type PresentationStyle = 'DIRECT' | 'ANALYTICAL' | 'STRATEGIC' | 'MINIMAL';
export type UrgencyLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export class InterventionService {
  static getAdaptedStyle(projectId: string, orgId: string): { style: PresentationStyle, urgency: UrgencyLevel } {
    const report = AdoptionService.getAdoptionReport(projectId, orgId);
    const { adoptionRate, overrideRate } = report.metrics;
    
    // Default style
    let style: PresentationStyle = 'ANALYTICAL';
    let urgency: UrgencyLevel = 'MEDIUM';

    // 1. If override rate is high, users are rejecting suggestions. 
    // Maybe they are too complex or don't feel urgent.
    if (overrideRate > 0.3) {
      style = 'DIRECT';
      urgency = 'HIGH';
    }

    // 2. Analyze rejection reasons
    const rejections = report.rejectionInsights;
    const lackOfClarity = rejections.filter(r => 
      r.reason.toLowerCase().includes('clarity') || 
      r.reason.toLowerCase().includes('understand') ||
      r.reason.toLowerCase().includes('why')
    ).length;
    
    if (lackOfClarity > 0) {
      style = 'STRATEGIC'; // Provide more long-term context
    }

    // 3. If adoption is very high, stop bothering them with long text
    if (adoptionRate > 0.8 && overrideRate < 0.1) {
      style = 'MINIMAL';
    }

    // Feedback Loop: Check if we just changed style
    const lastAdaptation = db.prepare('SELECT afterStyle FROM adaptation_log WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC LIMIT 1').get(projectId, orgId) as any;
    if (lastAdaptation && lastAdaptation.afterStyle !== style) {
      this.logAdaptation(projectId, orgId, lastAdaptation.afterStyle, style, "Behavioral shift detected in adoption metrics.");
    } else if (!lastAdaptation) {
      this.logAdaptation(projectId, orgId, 'NONE', style, "Initial style assignment.");
    }

    return { style, urgency };
  }

  static logAdaptation(projectId: string, orgId: string, beforeStyle: string, afterStyle: string, reason: string) {
    db.prepare(`
      INSERT INTO adaptation_log (id, projectId, orgId, beforeStyle, afterStyle, reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), projectId, orgId, beforeStyle, afterStyle, reason);
  }

  static getAdaptationHistory(projectId: string, orgId: string) {
    return db.prepare('SELECT * FROM adaptation_log WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC').all(projectId, orgId);
  }
}
