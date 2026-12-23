import AdminProductEditor from '../components/AdminProductEditor';
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Box, Button, Paper, Typography, Alert, CircularProgress, Table, TableBody, TableCell, TableHead, TableRow, Stack, TextField, MenuItem } from '@mui/material';
import { apiClient } from '../services/apiClient';

const sections = ['overview', 'products', 'inventory', 'orders', 'customers', 'payments', 'analytics', 'activity'];
export default function Admin() {
  const location = useLocation();
  const section = location.pathname.split('/')[2] || 'overview';
  const [editingProduct, setEditingProduct] = React.useState(null);
  const [search, setSearch] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [customerOrders, setCustomerOrders] = React.useState(null);
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [revision, setRevision] = React.useState(0);
  const [selected, setSelected] = React.useState('');
  const [delta, setDelta] = React.useState('');
  const [target, setTarget] = React.useState('PROCESSING');
  const [carrier, setCarrier] = React.useState('');
  const [trackingNumber, setTrackingNumber] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const applyAction = async event => {
    event.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    setError('');
    try {
      if (section === 'inventory') {
        const amount = Number(delta);
        if (!Number.isSafeInteger(amount) || !amount) throw new Error('Enter a nonzero integer adjustment');
        await apiClient.post('admin/inventory/' + selected + '/adjust', { delta: amount });
      } else {
        await apiClient.post('admin/orders/' + selected + '/fulfill', {
          status: target, ...(target === 'SHIPPED' ? { shipment: { carrier, trackingNumber } } : {}),
        });
      }
      setRevision(value => value + 1);
      setSelected('');
      setDelta('');
    } catch (failure) {
      setError(failure.response?.data?.error || failure.message || 'Unable to save changes');
    } finally {
      setSaving(false);
    }
  };
  React.useEffect(() => { setPage(1); setSelected(''); setSearch(''); setQuery(''); setCustomerOrders(null); }, [section]);
  React.useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    apiClient.get('admin/' + section, { params: { page, q: query } })
      .then(response => { if (active) setData(response.data); })
      .catch(failure => { if (active) setError(failure.response?.data?.error || 'Unable to load administration data'); });
    return () => { active = false; };
  }, [section, page, revision, query]);
  const items = data?.items || data?.recentOrders || data?.daily || [];
  const columns = section === 'analytics' ? ['_id', 'revenuePaise', 'orders'] : section === 'customers' ? ['name', 'email', 'disabled']
    : ['products', 'inventory'].includes(section) ? ['name', 'price', 'stock', 'category']
    : section === 'activity' ? ['action', 'resource', 'createdAt']
    : ['orderNumber', 'paymentStatus', 'total', 'createdAt'];
  return <Box sx={{ maxWidth: 1400, mx: 'auto', p: { xs: 2, md: 4 } }}>
    <Typography variant="h4" gutterBottom>Administration</Typography>
    <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 3 }}>
      {sections.map(name => <Button key={name} component={Link} to={name === 'overview' ? '/admin' : '/admin/' + name} variant={section === name ? 'contained' : 'outlined'}>{name}</Button>)}
    </Stack>
    {editingProduct && <AdminProductEditor product={editingProduct} onClose={() => setEditingProduct(null)} onSaved={() => { setEditingProduct(null); setRevision(value => value + 1); }} />}
    {['products', 'inventory', 'customers', 'orders', 'payments'].includes(section) && <Stack component="form" direction="row" gap={2} sx={{ mb: 3 }} onSubmit={event => { event.preventDefault(); setPage(1); setQuery(search); }}>
      <TextField size="small" label="Search records" value={search} onChange={event => setSearch(event.target.value)} />
      <Button type="submit" variant="outlined">Search</Button>
      {section === 'products' && <Button variant="contained" onClick={() => setEditingProduct({})}>Add product</Button>}
    </Stack>}
    {customerOrders && <Paper sx={{ p: 2, mb: 3 }}>
      <Typography variant="h6">Customer orders</Typography>
      {customerOrders.length ? customerOrders.map(order => <Typography key={order._id}>{order.orderNumber} · {order.status || order.paymentStatus}</Typography>) : <Typography>No orders found.</Typography>}
      <Button onClick={() => setCustomerOrders(null)}>Close</Button>
    </Paper>}
    {error && <Alert severity="error">{error}</Alert>}
    {!data && !error && <CircularProgress aria-label="Loading administration data" />}
    {data && <>
      {['inventory', 'orders'].includes(section) && <Paper component="form" onSubmit={applyAction} sx={{ p: 2, mb: 3 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} gap={2}>
          <TextField select label={section === 'inventory' ? 'Product' : 'Order'} value={selected} onChange={event => setSelected(event.target.value)} required sx={{ minWidth: 220 }}>
            {items.map(item => <MenuItem key={item._id} value={item._id}>{item.name || item.orderNumber}</MenuItem>)}
          </TextField>
          {section === 'inventory' ? <TextField label="Stock adjustment" type="number" value={delta} onChange={event => setDelta(event.target.value)} required /> : <>
            <TextField select label="Next status" value={target} onChange={event => setTarget(event.target.value)}>
              {['PROCESSING', 'SHIPPED', 'DELIVERED'].map(status => <MenuItem key={status} value={status}>{status}</MenuItem>)}
            </TextField>
            {target === 'SHIPPED' && <>
              <TextField label="Carrier" value={carrier} onChange={event => setCarrier(event.target.value)} required />
              <TextField label="Tracking number" value={trackingNumber} onChange={event => setTrackingNumber(event.target.value)} required />
            </>}
          </>}
          <Button type="submit" variant="contained" disabled={saving || !selected}>{saving ? 'Saving…' : 'Save'}</Button>
        </Stack>
      </Paper>}
      {section === 'overview' && <Stack direction={{ xs: 'column', md: 'row' }} gap={2} sx={{ mb: 3 }}>
        {[['Verified revenue', '₹' + (data.verifiedRevenuePaise / 100).toFixed(2)], ['Orders', data.orders], ['Customers', data.customers], ['Products', data.products]].map(([label, value]) =>
          <Paper key={label} sx={{ p: 3, flex: 1 }}><Typography>{label}</Typography><Typography variant="h5">{value}</Typography></Paper>)}
      </Stack>}
      <Paper sx={{ overflowX: 'auto' }}>
        <Table><TableHead><TableRow>{columns.map(column => <TableCell key={column}>{column}</TableCell>)}{['products', 'customers'].includes(section) && <TableCell>Actions</TableCell>}</TableRow></TableHead>
          <TableBody>{items.map(item => <TableRow key={item._id}>{columns.map(column => <TableCell key={column}>{String(item[column] ?? '—')}</TableCell>)}
            {section === 'products' && <TableCell><Button onClick={() => setEditingProduct(item)}>Edit</Button></TableCell>}
            {section === 'customers' && <TableCell>
              <Button disabled={saving} onClick={async () => {
                setSaving(true);
                try { await apiClient.put('admin/customers/' + item._id + '/status', { disabled: !item.disabled }); setRevision(value => value + 1); }
                catch (failure) { setError(failure.response?.data?.error || 'Unable to update account'); }
                finally { setSaving(false); }
              }}>{item.disabled ? 'Enable' : 'Disable'}</Button>
              <Button onClick={async () => {
                try { const response = await apiClient.get('admin/customers/' + item._id + '/orders'); setCustomerOrders(response.data.items); }
                catch { setError('Unable to load customer orders'); }
              }}>Orders</Button>
            </TableCell>}
          </TableRow>)}</TableBody>
        </Table>
        {!items.length && <Typography sx={{ p: 3 }}>No records found.</Typography>}
      </Paper>
      {data.total !== undefined && <Stack direction="row" alignItems="center" gap={2} sx={{ mt: 2 }}>
        <Button disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button>
        <Typography>Page {page}</Typography>
        <Button disabled={page * data.limit >= data.total} onClick={() => setPage(value => value + 1)}>Next</Button>
      </Stack>}
    </>}
  </Box>;
}
