import { Request, Response } from 'express';
import { SimulationService } from '../services/simulation/simulation.service.js';

export class SimulationController {
  static async run(req: Request, res: Response) {
    try {
      const { scenario } = req.body;
      if (!scenario) {
          return res.status(400).json({ error: "Scenario (A, B, C, or D) is required." });
      }
      
      const report = await SimulationService.runSimulation(scenario);
      return res.status(200).json(report);
    } catch (e: any) {
      console.error("Simulation failed:", e);
      return res.status(500).json({ error: e.message || "Internal error" });
    }
  }

  static async runAll(req: Request, res: Response) {
    try {
      const scenarios = ['A', 'B', 'C', 'D'];
      const reports = [];
      for (const s of scenarios) {
          const r = await SimulationService.runSimulation(s);
          reports.push({ scenario: s, report: r });
      }
      return res.status(200).json(reports);
    } catch (e: any) {
      console.error("Batch simulation failed:", e);
      return res.status(500).json({ error: e.message || "Internal error" });
    }
  }
}
