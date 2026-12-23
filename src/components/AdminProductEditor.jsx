import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button, Alert, Stack } from '@mui/material';
import { apiClient } from '../services/apiClient';

export default function AdminProductEditor({ product, onClose, onSaved }) {
  const [form, setForm] = React.useState({ name: '', description: '', category: '', image: '', brand: '', price: '', ...product });
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { ...form, price: Number(form.price) };
      if (product?._id) await apiClient.put('admin/products/' + product._id, payload);
      else await apiClient.post('admin/products', payload);
      onSaved();
    } catch (failure) {
      setError(failure.response?.data?.error || 'Unable to save product');
    } finally {
      setSaving(false);
    }
  };
  return <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
    <form onSubmit={save}>
      <DialogTitle>{product?._id ? 'Edit product' : 'Add product'}</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {['name', 'description', 'category', 'brand', 'image', 'price'].map(field =>
            <TextField key={field} label={field === 'image' ? 'Image URL (HTTPS)' : field === 'price' ? 'Catalog price (storefront multiplies by 90 for INR)' : field}
              value={form[field]} type={field === 'price' ? 'number' : 'text'} required={field !== 'brand'}
              multiline={field === 'description'} minRows={field === 'description' ? 3 : undefined}
              inputProps={field === 'price' ? { min: 0, step: '0.01' } : undefined}
              onChange={event => setForm(current => ({ ...current, [field]: event.target.value }))} />)}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving} variant="contained">{saving ? 'Saving…' : 'Save product'}</Button></DialogActions>
    </form>
  </Dialog>;
}
