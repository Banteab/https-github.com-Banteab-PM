import { db } from '../db.js';
import { GithubService } from '../integrations/github.service.js';
import { v4 as uuidv4 } from 'uuid';

export interface ModuleMap {
  name: string;
  files: string[];
  complexity: 'low' | 'medium' | 'high';
}

export interface OwnershipMap {
  [filePath: string]: {
    owner: string;
    secondaryOwners: string[];
  };
}

export class RepoIntelligenceService {
  static async buildProjectMap(projectId: string, repoUrl: string, orgId: string = 'demo_org') {
    console.log(`[RepoIntelligence] Scanning project: ${projectId} (${repoUrl})`);
    
    // 1. Fetch file list
    const fileList = await GithubService.fetchRepositoryTree(projectId, orgId);
    
    // 2. Identify Modules (Top-level folders)
    const modules: ModuleMap[] = this.identifyModules(fileList);
    
    // Store modules in SQLite
    const insertModule = db.prepare(`
      INSERT INTO modules (id, projectId, orgId, name, files, complexity)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    db.prepare('DELETE FROM modules WHERE projectId = ? AND orgId = ?').run(projectId, orgId);
    
    const moduleTx = db.transaction((mods: ModuleMap[]) => {
      for (const m of mods) {
        insertModule.run(uuidv4(), projectId, orgId, m.name, JSON.stringify(m.files), m.complexity);
      }
    });
    moduleTx(modules);
    
    // 3. Map Ownership (Simulating counting commits per file per user utilizing commit_log)
    const commits = db.prepare(`SELECT author, files_changed FROM commit_log WHERE projectId = ? AND orgId = ?`).all(projectId, orgId) as any[];

    // Extract co-change patterns and ownership
    const coChangeCounts: Record<string, Record<string, number>> = {};
    const ownership = this.mapOwnershipTelemetry(projectId, orgId, fileList, commits);

    commits.forEach(commit => {
        if (commit.files_changed) {
            try {
                const changedFiles = JSON.parse(commit.files_changed);
                for (let i = 0; i < changedFiles.length; i++) {
                    for (let j = i + 1; j < changedFiles.length; j++) {
                        const f1 = changedFiles[i];
                        const f2 = changedFiles[j];
                        if (!coChangeCounts[f1]) coChangeCounts[f1] = {};
                        if (!coChangeCounts[f2]) coChangeCounts[f2] = {};
                        coChangeCounts[f1][f2] = (coChangeCounts[f1][f2] || 0) + 1;
                        coChangeCounts[f2][f1] = (coChangeCounts[f2][f1] || 0) + 1;
                    }
                }
            } catch (e) {}
        }
    });

    const ownTx = db.transaction((files: string[], own: OwnershipMap) => {
      // Clear file_ownership
      db.prepare('DELETE FROM file_ownership WHERE projectId = ? AND orgId = ?').run(projectId, orgId);
      
      const insertOwnership = db.prepare(`
        INSERT INTO file_ownership (id, projectId, orgId, filePath, owner, secondaryOwners)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const f of files) {
        insertOwnership.run(
          uuidv4(), 
          projectId, 
          orgId, 
          f, 
          own[f]?.owner || 'unassigned', 
          JSON.stringify(own[f]?.secondaryOwners || [])
        );
      }
    });
    ownTx(fileList, ownership);

    // 4. Build Codebase Intelligence Graph
    const graphTx = db.transaction(() => {
      db.prepare('DELETE FROM code_edges WHERE projectId = ? AND orgId = ?').run(projectId, orgId);
      db.prepare('DELETE FROM code_nodes WHERE projectId = ? AND orgId = ?').run(projectId, orgId);

      const insertNode = db.prepare(`
        INSERT INTO code_nodes (id, projectId, orgId, type, path, metadata)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      const insertEdge = db.prepare(`
        INSERT INTO code_edges (id, projectId, orgId, sourceNodeId, targetNodeId, relationType, weight)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const nodeMap = new Map<string, string>(); // path -> id
      
      // Add Modules as nodes
      for (const m of modules) {
        const id = uuidv4();
        nodeMap.set(`module:${m.name}`, id);
        insertNode.run(id, projectId, orgId, 'module', m.name, JSON.stringify({ complexity: m.complexity }));
      }

      // Add Files as nodes
      for (const f of fileList) {
        const id = uuidv4();
        nodeMap.set(`file:${f}`, id);
        insertNode.run(id, projectId, orgId, 'file', f, JSON.stringify({ owner: ownership[f]?.owner }));
        
        // Link File to Module
        const rootModule = f.split('/')[0];
        if (nodeMap.has(`module:${rootModule}`)) {
           insertEdge.run(uuidv4(), projectId, orgId, id, nodeMap.get(`module:${rootModule}`)!, 'belongs_to_module', 1.0);
        }
      }

      // Extract semantic functions
      const semanticFunctions = RepoIntelligenceService.simulateSemanticParsing(fileList);
      for (const func of semanticFunctions) {
         const funcId = uuidv4();
         nodeMap.set(`function:${func.name}`, funcId);
         insertNode.run(funcId, projectId, orgId, 'function', func.name, "{}");
         
         const fileId = nodeMap.get(`file:${func.file}`);
         if (fileId) {
             insertEdge.run(uuidv4(), projectId, orgId, funcId, fileId, 'defined_in', 1.0);
         }
      }

      // Actively populate co-change edges from commit history
      for (const f1 of Object.keys(coChangeCounts)) {
          const targets = coChangeCounts[f1];
          for (const f2 of Object.keys(targets)) {
              if (targets[f2] > 1) { // more than 1 co-change to consider significant
                  const sourceId = nodeMap.get(`file:${f1}`);
                  const targetId = nodeMap.get(`file:${f2}`);
                  if (sourceId && targetId) {
                      // Normalize weight between 0 and 1
                      const weight = Math.min(targets[f2] / 10.0, 1.0);
                      insertEdge.run(uuidv4(), projectId, orgId, sourceId, targetId, 'co_change', weight);
                  }
              }
          }
      }
    });

    graphTx();

    return { projectId, modules, ownership };
  }

  private static identifyModules(files: string[]): ModuleMap[] {
    const moduleSet = new Set<string>();
    files.forEach(f => {
      const parts = f.split('/');
      if (parts.length > 1) {
        moduleSet.add(parts[0]);
      }
    });

    return Array.from(moduleSet).map(m => ({
      name: m,
      files: files.filter(f => f.startsWith(m)),
      complexity: this.calculateComplexity(files.filter(f => f.startsWith(m)))
    }));
  }

  private static calculateComplexity(files: string[]): 'low' | 'medium' | 'high' {
    if (files.length > 50) return 'high';
    if (files.length > 10) return 'medium';
    return 'low';
  }

  private static simulateSemanticParsing(files: string[]) {
    // Simulates an AST extracting functions and their calls
    const functions: any[] = [];
    files.forEach(f => {
       // Mock function creation for meaningful files
       if (f.endsWith('.ts') || f.endsWith('.js') || f.endsWith('.py')) {
           const funcName = `process_${f.split('/').pop()?.split('.')[0]}`;
           functions.push({
               file: f,
               name: funcName
           });
       }
    });
    return functions;
  }

  static getImpactGraph(projectId: string, filePath: string) {
    const fileNode = db.prepare('SELECT id FROM code_nodes WHERE projectId = ? AND type = "file" AND path = ?').get(projectId, filePath) as any;
    if (!fileNode) return { directImpacts: [], moduleImpacts: [], semanticFunctions: [] };

    // What imports this file? (Target -> Source)
    const directImpacts = db.prepare(`
      SELECT n.path, n.type 
      FROM code_edges e
      JOIN code_nodes n ON e.sourceNodeId = n.id
      WHERE e.targetNodeId = ? AND e.relationType = 'imports'
    `).all(fileNode.id) as any[];

    // Which module owns this file?
    const moduleImpacts = db.prepare(`
      SELECT n.path as moduleName
      FROM code_edges e
      JOIN code_nodes n ON e.targetNodeId = n.id
      WHERE e.sourceNodeId = ? AND e.relationType = 'belongs_to_module'
    `).all(fileNode.id) as any[];

    // What functions are defined in this file?
    const semanticFunctions = db.prepare(`
      SELECT n.path as functionName
      FROM code_edges e
      JOIN code_nodes n ON e.sourceNodeId = n.id
      WHERE e.targetNodeId = ? AND e.relationType = 'defined_in'
    `).all(fileNode.id) as any[];

    return { directImpacts, moduleImpacts, semanticFunctions };
  }
  private static mapOwnershipTelemetry(projectId: string, orgId: string, files: string[], commits: any[]): OwnershipMap {
    // Tally file change frequency and contributor frequency
    const fileAuthorCount: Record<string, Record<string, number>> = {};
    const fallbackAuthorTally: Record<string, number> = {};

    commits.forEach(commit => {
        fallbackAuthorTally[commit.author] = (fallbackAuthorTally[commit.author] || 0) + 1;
        if (commit.files_changed) {
            try {
                const changedFiles = JSON.parse(commit.files_changed);
                changedFiles.forEach((f: string) => {
                    if (!fileAuthorCount[f]) fileAuthorCount[f] = {};
                    fileAuthorCount[f][commit.author] = (fileAuthorCount[f][commit.author] || 0) + 1;
                });
            } catch (e) {}
        }
    });

    const fallbackAuthor = Object.keys(fallbackAuthorTally).sort((a, b) => fallbackAuthorTally[b] - fallbackAuthorTally[a])[0] || 'unassigned';
    
    const map: OwnershipMap = {};
    files.forEach(f => {
      if (fileAuthorCount[f]) {
          const sortedAuthors = Object.keys(fileAuthorCount[f]).sort((a, b) => fileAuthorCount[f][b] - fileAuthorCount[f][a]);
          map[f] = { owner: sortedAuthors[0], secondaryOwners: sortedAuthors.slice(1, 3) };
      } else {
        map[f] = { owner: fallbackAuthor, secondaryOwners: [] };
      }
    });
    return map;
  }
}
