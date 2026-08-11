import type { Claim, Procedure } from '../api/client';
import './ClaimCard.css';

interface Props {
  claim: Claim;
}

export function ClaimCard({ claim }: Props) {
  const isPatientValid = claim.validation?.isValid ?? true;

  const renderField = (label: string, value: string, fieldKey: string, scoreObj?: Record<string, number>, errObj?: Record<string, string>) => {
    const score = scoreObj?.[fieldKey];
    const error = errObj?.[fieldKey];

    // Default to valid if no score is present, but if score is exactly 0, flag it.
    const isLowConfidence = score === 0;

    return (
      <div className={`field-box ${isLowConfidence ? 'score-low' : 'score-high'}`}>
        <span className="field-label">{label}</span>
        <span className={`field-value ${!value ? 'text-muted' : ''}`}>{value || '—'}</span>
        {error && <span className="field-error">{error}</span>}
      </div>
    );
  };

  return (
    <div className="claim-card glass-panel animate-slide-up">
      <div className="claim-header flex justify-between items-center">
        <div>
          <h2 style={{ margin: 0 }}>{claim["Patient Name"] || 'Unknown Patient'}</h2>
          <p className="text-muted" style={{ margin: 0 }}>ID: {claim.Patient || 'N/A'}</p>
        </div>
        <div className={`badge ${isPatientValid ? 'badge-success' : 'badge-error'}`}>
          {isPatientValid ? 'Valid' : 'Action Required'}
        </div>
      </div>

      <div className="claim-meta grid md:grid-cols-2 gap-md" style={{ marginTop: '1rem', marginBottom: '1.5rem' }}>
        {renderField('Doctor', claim.Doctor, 'Doctor', claim.validation?.field_scores, claim.validation?.errors)}
        {renderField('Facility', claim.Facility, 'Facility', claim.validation?.field_scores, claim.validation?.errors)}
      </div>

      {claim.validation?.errors?.Patient && (
        <div className="patient-error" style={{ color: 'var(--error)', marginBottom: '1rem', fontSize: '0.875rem' }}>
          ⚠ {claim.validation.errors.Patient}
        </div>
      )}

      <h3 style={{ marginTop: '1rem', color: 'var(--accent-cyan)' }}>Procedures</h3>
      <div className="procedures-list">
        {(claim.Procedures || []).map((proc: Procedure, idx: number) => {
          const pValid = proc.validation?.isValid ?? true;
          return (
            <div key={idx} className={`procedure-item ${!pValid ? 'proc-invalid' : ''}`}>
              <div className="grid md:grid-cols-3 gap-sm">
                {renderField('Procedure', proc.Procedure, 'Procedure', proc.validation?.field_scores, proc.validation?.errors)}
                {renderField('Dx1', proc.Dx1, 'Dx1', proc.validation?.field_scores, proc.validation?.errors)}
                {renderField('Amount', proc.Amount, 'Amount', proc.validation?.field_scores, proc.validation?.errors)}
              </div>
              <div className="grid md:grid-cols-3 gap-sm" style={{ marginTop: '0.5rem' }}>
                {renderField('Units', proc.Units, 'Units', proc.validation?.field_scores, proc.validation?.errors)}
                {renderField('ServFrom', proc.ServFrom, 'ServFrom', proc.validation?.field_scores, proc.validation?.errors)}
                {renderField('Thru', proc.Thru, 'Thru', proc.validation?.field_scores, proc.validation?.errors)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
