import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { OperationalPersonaService } from './persona.service.js';

export class ReflectionEngine {
    /**
     * Synthesizes the last 24h of workspace activity into a reflection.
     */
    static async reflect(orgId: string, projectId: string) {
        // 1. Gather recent friction and activity
        const activity = db.prepare(`
            SELECT action, metadata, createdAt FROM task_activity
            WHERE orgId = ? AND projectId = ? AND createdAt > datetime('now', '-24 hours')
        `).all(orgId, projectId) as any[];

        const friction = db.prepare(`
            SELECT type, reason FROM friction_improvements
            WHERE orgId = ? AND projectId = ? AND createdAt > datetime('now', '-24 hours')
        `).all(orgId, projectId) as any[];

        if (activity.length === 0) return;

        // 2. Synthesize (In a full scale system, this would call LLMService)
        const categories = friction.map(f => f.type);
        const frictionReason = friction.length > 0 ? friction[0].reason : 'None detected';
        
        const summary = OperationalPersonaService.refine(
            `Engineering friction emerged in ${categories.join(', ') || 'execution pipeline'}. Root cause: ${frictionReason}. Baseline velocity remains stable but optimization is recommended in module transitions.`
        );

        // 3. Store for Engineering Memory
        db.prepare(`
            INSERT INTO workspace_patterns (id, orgId, category, pattern, impactScore)
            VALUES (?, ?, ?, ?, ?)
        `).run(uuidv4(), orgId, 'quality', summary, 0.7);

        console.log(`[ReflectionEngine] Workspace reflection stored for ${orgId}`);
    }

    /**
     * Retrieves the latest operational reflection.
     */
    static getLatestReflection(orgId: string, projectId: string) {
        return db.prepare(`
            SELECT pattern, lastObserved FROM workspace_patterns
            WHERE orgId = ? AND category = 'quality'
            ORDER BY lastObserved DESC LIMIT 1
        `).get(orgId) as { pattern: string; lastObserved: string } | undefined;
    }
}
