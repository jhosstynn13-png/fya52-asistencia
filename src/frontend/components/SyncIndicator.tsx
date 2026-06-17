import React, { useState, useEffect } from 'react';
import { supabaseService } from '../../backend/services/supabaseService';
import { Database } from 'lucide-react';

export const SyncIndicator: React.FC = () => {
    const [lastSync, setLastSync] = useState<Date>(new Date());
    const [pulsing, setPulsing] = useState(false);
    const [connected, setConnected] = useState(true);

    useEffect(() => {
        const tables = ['users', 'students', 'attendance_records', 'classroom_requests', 'system_settings', 'entry_students'];
        let pulseTimeout: NodeJS.Timeout;

        const subs = tables.map(table => {
            return supabaseService.subscribeToTable(table, () => {
                setLastSync(new Date());
                setPulsing(true);
                if (pulseTimeout) clearTimeout(pulseTimeout);
                pulseTimeout = setTimeout(() => setPulsing(false), 2000);
            });
        });

        return () => {
            subs.forEach(s => s.unsubscribe());
            if (pulseTimeout) clearTimeout(pulseTimeout);
        };
    }, []);

    return (
        <div className="flex items-center gap-2 px-3 py-2 bg-white rounded-lg border border-gray-200 shadow-sm transition-all hover:shadow-md">
            <div className="relative flex items-center justify-center">
                <Database size={14} className={connected ? 'text-green-500' : 'text-red-500'} />
                {pulsing && <div className="absolute inset-0 w-full h-full rounded-full bg-green-400 animate-ping opacity-25"></div>}
            </div>
            <div className="flex flex-col">
                <span className="text-[10px] font-bold text-gray-500 uppercase leading-none">Supabase Real-time</span>
                <span className="text-[9px] text-gray-400 font-medium">
                    Última act: {lastSync.toLocaleTimeString()}
                </span>
            </div>
        </div>
    );
};
