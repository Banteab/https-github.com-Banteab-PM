import { db } from '../../db.js';

export interface ImpactAnalysis {
    directAffected: string[];
    indirectAffected: string[];
    riskScore: number;
    summary: string;
}

export class ImpactEngine {
    /**
     * Traces the semantic graph to find the blast radius of a file change.
     */
    static traceImpact(projectId: string, orgId: string, affectedFiles: string[]): ImpactAnalysis {
        const directNodes = db.prepare(`
            SELECT id, path FROM code_nodes 
            WHERE projectId = ? AND path IN (${affectedFiles.map(() => '?').join(',')})
        `).all(projectId, ...affectedFiles) as { id: string, path: string }[];

        const indirectAffected = new Set<string>();
        let riskScore = affectedFiles.length * 5;

        for (const node of directNodes) {
            // Find nodes that IMPORT this node (Target -> Source rel)
            const relations = db.prepare(`
                SELECT n.path FROM code_edges e
                JOIN code_nodes n ON e.sourceNodeId = n.id
                WHERE e.targetNodeId = ? AND e.relationType = 'imports'
            `).all(node.id) as { path: string }[];

            relations.forEach(r => indirectAffected.add(r.path));
        }

        riskScore += (indirectAffected.size * 10);
        
        const summary = indirectAffected.size > 0 
            ? `Change trace: Affects ${affectedFiles.length} files directly. Propagation detected in ${indirectAffected.size} related modules (Blast Radius: MEDIUM).`
            : `Change trace: Localized impact. No significant propagation detected.`;

        return {
            directAffected: affectedFiles,
            indirectAffected: Array.from(indirectAffected),
            riskScore: Math.min(100, riskScore),
            summary
        };
    }
}
