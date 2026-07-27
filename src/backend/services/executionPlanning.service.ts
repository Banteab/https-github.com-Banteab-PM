import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export interface ExecutionPhase {
    title: string;
    description: string;
    tasks: {
        title: string;
        reasoning: string;
        affectedModules: string[];
        complexity: 'low' | 'medium' | 'high';
        estimatedHours: number;
        dependencies: string[];
    }[];
}

export interface ExecutionPlan {
    projectId: string;
    missionObjective: string;
    phases: ExecutionPhase[];
    teamRequirements: {
        engineers: number;
        distribution: string;
        ownership: string;
    };
    estimate: {
        duration: string;
        risk: 'LOW' | 'MEDIUM' | 'HIGH';
    };
}

export class ExecutionPlanningService {
    static async generatePlan(projectId: string, intent: string): Promise<ExecutionPlan> {
        // In a real system, this would be an LLM call using the codebase context + intent
        
        const plan: ExecutionPlan = {
            projectId,
            missionObjective: intent,
            phases: [
                {
                    title: "Phase 1: Foundation & Stability",
                    description: "Address code-coupling and stabilize authentication middleware.",
                    tasks: [
                        {
                            title: "Decouple Auth Middleware from Session Logic",
                            reasoning: "Current coupling increases risk of regression in unrelated modules.",
                            affectedModules: ["src/backend/middlewares/auth.ts", "src/backend/lib/session.ts"],
                            complexity: 'high',
                            estimatedHours: 12,
                            dependencies: []
                        },
                        {
                            title: "Implement Granular Permission Caching",
                            reasoning: "Improve API latency by reducing redundant auth database lookups.",
                            affectedModules: ["src/backend/services/permission.service.ts"],
                            complexity: 'medium',
                            estimatedHours: 8,
                            dependencies: ["Decouple Auth Middleware"]
                        }
                    ]
                },
                {
                    title: "Phase 2: Billing & Subscriptions",
                    description: "Introduce core billing infrastructure and Stripe integration.",
                    tasks: [
                        {
                            title: "Setup Stripe Webhook Handlers",
                            reasoning: "Securely handle asynchronous payment events.",
                            affectedModules: ["src/backend/routes/webhook.routes.ts"],
                            complexity: 'medium',
                            estimatedHours: 6,
                            dependencies: []
                        },
                        {
                            title: "Implement Subscription Schema",
                            reasoning: "Persistence layer for managing user tiers.",
                            affectedModules: ["src/backend/db.ts", "src/backend/models/subscription.ts"],
                            complexity: 'low',
                            estimatedHours: 4,
                            dependencies: []
                        }
                    ]
                }
            ],
            teamRequirements: {
                engineers: 3,
                distribution: "2 Backend, 1 Frontend",
                ownership: "Backend focus for middleware refactor; Frontend for billing dashboard."
            },
            estimate: {
                duration: "4 Weeks",
                risk: 'MEDIUM'
            }
        };

        // Persist the tasks to the DB so they appear in Mission Control later
        db.transaction(() => {
            for (const phase of plan.phases) {
                for (const task of phase.tasks) {
                    db.prepare(`
                        INSERT INTO tasks (id, projectId, orgId, title, description, status, estimatedHours)
                        VALUES (?, ?, (SELECT orgId FROM projects WHERE id = ?), ?, ?, 'pending', ?)
                    `).run(
                        uuidv4(),
                        projectId,
                        projectId,
                        task.title,
                        task.reasoning,
                        task.estimatedHours
                    );
                }
            }
        })();

        return plan;
    }
}
