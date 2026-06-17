import React from 'react';
import { HelpCircle } from 'lucide-react';

interface HelpTooltipProps {
    text: string;
}

export const HelpTooltip: React.FC<HelpTooltipProps> = ({ text }) => {
    return (
        <div className="relative group inline-flex items-center text-gray-400 hover:text-primary-600 transition-colors cursor-help ml-2 align-middle">
            <HelpCircle size={18} />
            <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible w-64 p-3 bg-gray-900 border border-gray-700 text-white text-xs rounded-xl shadow-2xl z-[9999] text-center transition-all duration-200 ease-out font-normal -translate-y-2 group-hover:-translate-y-0 pointer-events-none">
                {text}
                <div className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-l-6 border-r-6 border-t-6 border-transparent border-t-gray-900 drop-shadow-xl"></div>
            </div>
        </div>
    );
};
