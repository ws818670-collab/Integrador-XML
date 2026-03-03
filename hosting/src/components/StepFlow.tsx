import React from 'react';

export type StepFlowType = 'credentials' | 'upload' | 'configuration' | 'processing' | 'result';

interface Step {
  id: StepFlowType;
  label: string;
  description: string;
  icon: string;
  completed: boolean;
  active: boolean;
  error?: boolean;
}

interface StepFlowProps {
  currentStep: StepFlowType;
  credentialsCompleted: boolean;
  uploadCompleted: boolean;
  configurationCompleted: boolean;
  processingCompleted: boolean;
  resultCompleted: boolean;
  hasErrors?: boolean;
}

export function StepFlow({
  currentStep,
  credentialsCompleted,
  uploadCompleted,
  configurationCompleted,
  processingCompleted,
  resultCompleted,
  hasErrors = false,
}: StepFlowProps) {
  const steps: Step[] = [
    {
      id: 'credentials',
      label: 'Credenciais',
      description: 'Configure suas credenciais Avalara',
      icon: '🔐',
      completed: credentialsCompleted,
      active: currentStep === 'credentials',
      error: hasErrors && currentStep === 'credentials',
    },
    {
      id: 'upload',
      label: 'Upload',
      description: 'Envie arquivos XML',
      icon: '📤',
      completed: uploadCompleted,
      active: currentStep === 'upload',
      error: hasErrors && currentStep === 'upload',
    },
    {
      id: 'configuration',
      label: 'Configuração',
      description: 'Selecione modelo e operação',
      icon: '⚙️',
      completed: configurationCompleted,
      active: currentStep === 'configuration',
      error: hasErrors && currentStep === 'configuration',
    },
    {
      id: 'processing',
      label: 'Processar',
      description: 'Envie para processamento',
      icon: '▶️',
      completed: processingCompleted,
      active: currentStep === 'processing',
      error: hasErrors && currentStep === 'processing',
    },
    {
      id: 'result',
      label: 'Resultado',
      description: 'Visualize os resultados',
      icon: '✔️',
      completed: resultCompleted,
      active: currentStep === 'result',
      error: hasErrors && currentStep === 'result',
    },
  ];

  return (
    <div className="step-flow-container">
      <div className="steps-wrapper">
        {steps.map((step, index) => (
          <React.Fragment key={step.id}>
            <div
              className={`step ${step.active ? 'active' : ''} ${
                step.completed ? 'completed' : ''
              } ${step.error ? 'error' : ''}`}
            >
              <div className="step-icon">
                {step.completed && !step.error ? '✓' : step.error ? '⚠️' : step.icon}
              </div>
              <div className="step-content">
                <div className="step-label">{step.label}</div>
                <div className="step-description">{step.description}</div>
              </div>
            </div>

            {index < steps.length - 1 && (
              <div
                className={`step-connector ${
                  step.completed ? 'completed' : ''
                }`}
              />
            )}
          </React.Fragment>
        ))}
      </div>

      <div className="step-progress-indicator">
        {[credentialsCompleted, uploadCompleted, configurationCompleted, processingCompleted, resultCompleted]
          .filter(Boolean).length} de 5 etapas completas
      </div>
    </div>
  );
}
