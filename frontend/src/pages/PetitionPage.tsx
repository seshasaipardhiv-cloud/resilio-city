import { Sheet, Arrow } from '../components/Atlas';
import { useState } from 'react';
import axios from 'axios';
import IndianLocationSelector, { type SelectedPlace } from '../components/IndianLocationSelector';

import { API } from '../utils/api';

interface Props {
  onBack: () => void;
  prefilledFromUser?: { name: string; email: string; phone: string } | null;
}

export default function PetitionPage({ onBack, prefilledFromUser }: Props) {
  const [name, setName] = useState(prefilledFromUser?.name || '');
  const [email, setEmail] = useState(prefilledFromUser?.email || '');
  const [phone, setPhone] = useState(prefilledFromUser?.phone || '');
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [petitionId, setPetitionId] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!name.trim() || !reason.trim()) {setError('Enter your name and a reason.');return;}
    if (!selectedPlace) {
      setError('Please select an Indian city, town or village from the list.');
      return;
    }
    setError(''); setLoading(true);
    try {
      const { data } = await axios.post(`${API}/petitions`, {
        user_name: name,
        user_email: email,
        user_phone: phone,
        city_name: selectedPlace.place_name,
        state: selectedPlace.state_name,
        district: selectedPlace.district_name,
        subdistrict_id: selectedPlace.subdistrict_id,
        subdistrict_name: selectedPlace.subdistrict_name,
        source_id: selectedPlace.source_id,
        source_version: selectedPlace.source_version,
        country: 'India',
        canonical_place_id: selectedPlace.canonical_place_id,
        place_type: selectedPlace.place_type,
        latitude: selectedPlace.latitude,
        longitude: selectedPlace.longitude,
        reason
      });
      if (data.success) {
        setPetitionId(data.petition_id);
        setSubmitted(true);
      } else {
        setError(data.message || 'Failed to submit petition');
      }
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Server error. Please try again.');
    } finally { setLoading(false); }
  };

  return <Sheet back={onBack} wide title={submitted?'Request received':'Request a city'} caption="City petitions">
    {submitted ? <div className="stack" role="status"><h2>{selectedPlace?.place_name}</h2>
      <p>Your petition is ready for review. Save your reference for future enquiries.</p>
      <strong>{petitionId || 'No reference returned'}</strong>
      <button className="primary" onClick={onBack}>Done <Arrow/></button>
    </div> : <form onSubmit={handleSubmit}>
      <p>Choose a place in India and explain why its roads should be included. Each request goes to an administrator for review.</p>
      <label className="field">Full name<input autoComplete="name" required value={name} onChange={e=>setName(e.target.value)}/></label>
      <label className="field">Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label className="field">Phone (optional)<input type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
      <div className="place-search"><IndianLocationSelector onLocationSelect={setSelectedPlace}/></div>
      <label className="field">Why add this place?<textarea rows={4} required value={reason} onChange={e=>setReason(e.target.value)} placeholder="Describe a local road or access problem."/></label>
      {error && <p role="alert" className="alert">{error}</p>}
      <button disabled={loading} className="primary">{loading?'Submitting…':'Submit petition'} <Arrow/></button>
    </form>}
  </Sheet>
}
