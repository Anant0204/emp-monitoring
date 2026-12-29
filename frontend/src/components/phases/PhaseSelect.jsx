import { useEffect, useState } from 'react';
import phaseService from '../../services/phaseService';

/**
 * The phase of a project, for the task forms. Loads the phases of the chosen project.
 * onChange(phaseId, phaseName): an empty id means "No phase".
 */
export function PhaseSelect({ projectId, value, onChange, className = '' }) {
    const [phases, setPhases] = useState([]);
    const [loadedFor, setLoadedFor] = useState(null); // the project whose phases are in the list

    useEffect(() => {
        let cancelled = false;
        setPhases([]);
        setLoadedFor(null);
        if (!projectId) return undefined;
        phaseService.list(projectId)
            .then((res) => { if (!cancelled) { setPhases(res.data?.phases || []); setLoadedFor(projectId); } })
            .catch(() => { if (!cancelled) { setPhases([]); setLoadedFor(projectId); } });
        return () => { cancelled = true; };
    }, [projectId]);

    // After a project change the old phase belongs to another project, so it is cleared
    useEffect(() => {
        if (loadedFor === projectId && value && !phases.some((p) => p.id === value)) onChange('', '');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phases, loadedFor, projectId]);

    const loading = !!projectId && loadedFor !== projectId;

    const handle = (e) => {
        const phase = phases.find((p) => p.id === e.target.value);
        onChange(e.target.value, phase ? phase.name : '');
    };

    return (
        <select value={value || ''} onChange={handle} disabled={!projectId || loading} className={className}>
            <option value="">
                {!projectId ? 'Choose a project first' : loading ? 'Loading phases...' : phases.length ? 'No phase' : 'No phases in this project'}
            </option>
            {phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
    );
}

export default PhaseSelect;
