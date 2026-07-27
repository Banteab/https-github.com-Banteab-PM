import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';

export class MemoryService {
    /**
     * Records a new observation about the codebase or execution.
     * If a similar pattern exists, increases frequency.
     */
    static async recordObservation(params: {
        projectId: string;
        orgId: string;
        modulePath: string;
        patternType: 'high_risk' | 'stable' | 'churn' | 'regression_prone';
        description: string;
        correlationIds?: string[];
    }) {
        const existing = db.prepare(`
            SELECT id, confidence FROM codebase_patterns 
            WHERE projectId = ? AND modulePath = ? AND patternType = ?
        `).get(params.projectId, params.modulePath, params.patternType) as any;

        if (existing) {
            db.prepare(`
                UPDATE codebase_patterns 
                SET confidence = MIN(1.0, confidence + 0.1), updatedAt = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(existing.id);
        } else {
            db.prepare(`
                INSERT INTO codebase_patterns (id, projectId, orgId, modulePath, patternType, description, correlationIds, confidence)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
                uuidv4(),
                params.projectId,
                params.orgId,
                params.modulePath,
                params.patternType,
                params.description,
                JSON.stringify(params.correlationIds || []),
                0.5
            );
        }
    }

    /**
     * Returns relevant patterns for a specific module or operation.
     */
    static getInsights(projectId: string, modules: string[]): string[] {
        if (modules.length === 0) return [];

        const placeholders = modules.map(() => '?').join(',');
        const patterns = db.prepare(`
            SELECT modulePath, patternType, description FROM codebase_patterns
            WHERE projectId = ? AND modulePath IN (${placeholders}) AND confidence > 0.6
        `).all(projectId, ...modules) as any[];

        return patterns.map(p => {
            const prefix = p.patternType === 'high_risk' ? 'Historically' : 'Observed';
            return `${prefix}: Modifications in ${p.modulePath} correlate with ${p.description}.`;
        });
    }

    /**
     * Summarizes team-wide patterns discovered over time.
     */
    static getWorkspaceWisdom(orgId: string): string[] {
        const patterns = db.prepare(`
            SELECT pattern FROM workspace_patterns 
            WHERE orgId = ? AND impactScore > 0.5
            ORDER BY frequency DESC LIMIT 3
        `).all(orgId) as any[];

        return patterns.map(p => p.pattern);
    }
}
