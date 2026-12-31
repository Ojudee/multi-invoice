import React from 'react';
import { CompanyInfo } from '../types';
import { UnivisionLogo } from './UnivisionLogo';

interface OrganizationBrandProps {
  company: CompanyInfo;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  light?: boolean;
  stacked?: boolean;
  emblemOnly?: boolean;
  showSubtitle?: boolean;
}

/** Renders the active organization's own identity in headers and printed sheets. */
export const OrganizationBrand: React.FC<OrganizationBrandProps> = ({
  company,
  className = '',
  size = 'md',
  light = false,
  stacked = false,
  emblemOnly = false,
  showSubtitle = true,
}) => {
  const name = company.name || 'Organization';
  const subtitle = company.tagline || '';
  const isUnivisionIdentity = /univision/i.test(`${name} ${subtitle}`);

  if (isUnivisionIdentity) {
    return (
      <UnivisionLogo
        className={className}
        size={size}
        light={light}
        stacked={stacked}
        emblemOnly={emblemOnly}
        showSubtitle={showSubtitle}
        brandName={name}
        brandSubtitle={subtitle}
      />
    );
  }

  const iconSize = size === 'sm' ? 32 : size === 'lg' ? 56 : size === 'xl' ? 72 : 44;
  const titleSize =
    size === 'sm'
      ? 'text-lg tracking-[0.06em]'
      : size === 'lg'
      ? 'text-2xl tracking-[0.08em]'
      : size === 'xl'
      ? 'text-3xl tracking-[0.08em]'
      : 'text-xl tracking-[0.06em]';
  const subtitleSize =
    size === 'sm' ? 'text-[8px]' : size === 'lg' ? 'text-[10px]' : size === 'xl' ? 'text-[12px]' : 'text-[9px]';
  const initial = name.trim().charAt(0).toUpperCase() || 'O';

  const emblem = (
    <div
      style={{ width: iconSize, height: iconSize }}
      className={`flex shrink-0 items-center justify-center rounded-xl border ${
        light ? 'border-amber-300/50 bg-amber-400/15 text-amber-200' : 'border-[#c59b53]/60 bg-[#0d2345] text-[#c59b53]'
      } ${emblemOnly ? className : ''}`}
    >
      <span className="font-black leading-none" style={{ fontSize: iconSize * 0.48 }}>
        {initial}
      </span>
    </div>
  );

  if (emblemOnly) return emblem;

  return (
    <div className={`flex ${stacked ? 'flex-col items-center text-center' : 'items-center gap-3'} ${className}`}>
      {emblem}
      <div className={`flex flex-col ${stacked ? 'items-center mt-2' : ''}`}>
        <span className={`font-black font-sans uppercase leading-tight ${titleSize} ${light ? 'text-white' : 'text-[#0d2345]'}`}>
          {name}
        </span>
        {showSubtitle && subtitle && (
          <span className={`mt-1 font-bold uppercase leading-tight ${subtitleSize} ${light ? 'text-slate-200' : 'text-[#3e3e3e]'}`}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
};
