import React from 'react';
import { useParams } from 'react-router';
import MissionControl from '../components/MissionControl';

export default function TodayView() {
  const { id } = useParams();
  
  if (!id) return (
    <div className="p-20 text-center font-mono text-[10px] uppercase tracking-widest text-zinc-600">
      Select an Active Operational Zone
    </div>
  );

  return (
    <div className="h-full">
      <MissionControl projectId={id} />
    </div>
  );
}
