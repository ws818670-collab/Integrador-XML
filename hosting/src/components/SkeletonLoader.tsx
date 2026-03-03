import React from 'react';
import './SkeletonLoader.css';

interface SkeletonLoaderProps {
  type?: 'page' | 'list' | 'card' | 'form';
  count?: number;
}

/**
 * SkeletonLoader: Loading placeholder animado
 * Usado como fallback do Suspense para lazy loading
 */
export function SkeletonLoader({ type = 'page', count = 3 }: SkeletonLoaderProps) {
  if (type === 'page') {
    return (
      <div className="skeleton-page">
        <div className="skeleton-header">
          <div className="skeleton-title" />
          <div className="skeleton-subtitle" />
        </div>
        <div className="skeleton-cards">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-line skeleton-line-lg" />
              <div className="skeleton-line" />
              <div className="skeleton-line skeleton-line-sm" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'list') {
    return (
      <div className="skeleton-list">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="skeleton-list-item">
            <div className="skeleton-circle" />
            <div className="skeleton-content">
              <div className="skeleton-line skeleton-line-md" />
              <div className="skeleton-line skeleton-line-sm" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'card') {
    return (
      <div className="skeleton-card">
        <div className="skeleton-line skeleton-line-lg" />
        <div className="skeleton-line" />
        <div className="skeleton-line skeleton-line-sm" />
      </div>
    );
  }

  if (type === 'form') {
    return (
      <div className="skeleton-form">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="skeleton-form-group">
            <div className="skeleton-line skeleton-line-xs" />
            <div className="skeleton-input" />
          </div>
        ))}
      </div>
    );
  }

  return null;
}
