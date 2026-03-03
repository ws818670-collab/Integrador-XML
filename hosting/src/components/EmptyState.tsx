import React from 'react';
import '../styles/empty-state.css';

export type EmptyStateType = 'no-credentials' | 'no-files' | 'no-client' | 'no-results' | 'custom';

interface EmptyStateProps {
  type: EmptyStateType;
  title: string;
  description: string;
  icon?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionSecondaryLabel?: string;
  onActionSecondary?: () => void;
  details?: string[];
}

export function EmptyState({
  type,
  title,
  description,
  icon,
  actionLabel,
  onAction,
  actionSecondaryLabel,
  onActionSecondary,
  details
}: EmptyStateProps) {
  const getDefaultIcon = () => {
    switch (type) {
      case 'no-credentials':
        return '🔐';
      case 'no-files':
        return '📁';
      case 'no-client':
        return '👥';
      case 'no-results':
        return '🔍';
      default:
        return '💡';
    }
  };

  const displayIcon = icon ?? getDefaultIcon();

  return (
    <div className="empty-state-container">
      <div className="empty-state-content">
        <div className="empty-state-icon">{displayIcon}</div>
        
        <h3 className="empty-state-title">{title}</h3>
        <p className="empty-state-description">{description}</p>

        {details && details.length > 0 && (
          <div className="empty-state-details">
            <ul>
              {details.map((detail, index) => (
                <li key={index}>{detail}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="empty-state-actions">
          {actionLabel && onAction && (
            <button 
              onClick={onAction}
              className="empty-state-action-primary"
            >
              {actionLabel}
            </button>
          )}
          {actionSecondaryLabel && onActionSecondary && (
            <button 
              onClick={onActionSecondary}
              className="empty-state-action-secondary"
            >
              {actionSecondaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
