
import { supabase } from '../lib/supabase';

/**
 * WhatsApp Notification Service using Fonnte
 * Dinamis mengambil data dari tabel 'settings'
 */

export const sendWANotification = async (message: string, target?: string, token?: string) => {
  let activeToken = token;
  let activeTarget = target;

  // Jika token tidak diberikan, coba ambil dari database settings
  if (!activeToken) {
    const { data: settings } = await supabase
      .from('settings')
      .select('fonnte_token, company_phone')
      .eq('id', 'global_config')
      .single();

    if (settings?.fonnte_token) {
      activeToken = settings.fonnte_token;
    }
    
    // Jika target tidak ada, gunakan nomor kantor dari settings sebagai default fallback
    if (!activeTarget && settings?.company_phone) {
      activeTarget = settings.company_phone;
    }
  }

  // Fallback terakhir jika benar-benar tidak ada token
  if (!activeToken || activeToken === 'your-fonnte-token' || activeToken === 'ENTER_TOKEN_HERE') {
    console.warn('⚠️ WhatsApp Gateway belum dikonfigurasi di menu Settings.');
    console.log('--- SIMULASI WHATSAPP ---');
    console.log('Target:', activeTarget || 'Tujuan tidak diatur');
    console.log('Pesan:', message);
    console.log('-------------------------');
    return { status: false, message: 'Simulated - No Token Found' };
  }

  try {
    const response = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        'Authorization': activeToken,
      },
      body: new URLSearchParams({
        target: activeTarget || '',
        message: message,
      }),
    });
    
    return await response.json();
  } catch (error) {
    console.error('Failed to send WA notification:', error);
    return null;
  }
};

export const formatNewRegistrationMessage = (data: {
  customerName: string;
  address: string;
  packageName: string;
  marketingName: string;
  technician1: string;
  technician2?: string;
  coordinates: string;
}) => {
  return `*🚨 PENDAFTARAN PSB BARU 🚨*
  
📅 *Waktu:* ${new Date().toLocaleString('id-ID')}
👤 *Pelanggan:* ${data.customerName.toUpperCase()}
📍 *Alamat:* ${data.address}
🗺️ *Koordinat:* ${data.coordinates}
📦 *Paket:* ${data.packageName}

--------------------------
📢 *Marketing:* ${data.marketingName}
🛠️ *Teknisi 1:* ${data.technician1}
🛠️ *Teknisi 2:* ${data.technician2 || '-'}

*Status:* Menunggu Survey Lapangan.
Silakan tim teknisi segera melakukan pengecekan lokasi.`;
};

export const formatStatusUpdateMessage = (data: {
  customerName: string;
  newStatus: string;
  packageName: string;
  updatedBy: string;
  notes?: string;
}) => {
  const statusEmoji: Record<string, string> = {
    'PENDING': '⏳',
    'SURVEY': '📍',
    'INSTALLATION': '🛠️',
    'INSTALLATION_COMPLETED': '📋',
    'ACTIVE': '✅',
    'CANCELLED': '❌'
  };

  const getDisplayLabel = (s: string) => {
    if (s === 'INSTALLATION') return 'PROCESS INSTALLATION';
    if (s === 'INSTALLATION_COMPLETED') return 'INSTALLATION COMPLETED';
    return s;
  };

  const emoji = statusEmoji[data.newStatus] || '🔔';
  const displayStatus = getDisplayLabel(data.newStatus);

  return `*${emoji} UPDATE STATUS PSB ${emoji}*

👤 *Pelanggan:* ${data.customerName.toUpperCase()}
📦 *Paket:* ${data.packageName}
🔄 *Status Baru:* *${displayStatus}*

--------------------------
📝 *Catatan:* ${data.notes || '-'}
👤 *Updated By:* ${data.updatedBy}
📅 *Waktu:* ${new Date().toLocaleString('id-ID')}

_Pesan otomatis sistem PSB Digital_`;
};
