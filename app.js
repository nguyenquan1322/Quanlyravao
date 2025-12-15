/* ===== FIREBASE CONFIG ===== */
const firebaseConfig = {
  databaseURL: "https://quanlyravao-986df-default-rtdb.firebaseio.com/"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const database = firebase.database();

let pendingUser = null;
let isRegistering = false;

/* ===== IMAGE TO BASE64 ===== */
function readImage(file) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

/* ===== TOAST NOTIFICATION ===== */
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast ${type} show`;
  
  setTimeout(() => {
    toast.className = 'toast';
  }, 4000);
}

/* ===== SHOW STATUS ===== */
function showStatus(message, type = 'waiting') {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = `status-message ${type} show`;
}

function hideStatus() {
  const status = document.getElementById('status');
  status.className = 'status-message';
}

/* ===== FILE INPUT HANDLER ===== */
document.getElementById('image').addEventListener('change', function(e) {
  const file = e.target.files[0];
  const fileName = document.getElementById('fileName');
  const preview = document.getElementById('imagePreview');
  
  if (file) {
    fileName.textContent = file.name;
    
    // Show preview
    const reader = new FileReader();
    reader.onload = function(e) {
      preview.innerHTML = `<img src="${e.target.result}" alt="Preview">`;
      preview.classList.add('active');
    }
    reader.readAsDataURL(file);
  } else {
    fileName.textContent = 'Chọn ảnh';
    preview.classList.remove('active');
    preview.innerHTML = '';
  }
});

/* ===== VALIDATE FORM ===== */
function validateForm() {
  const name = document.getElementById('name').value.trim();
  const rank = document.getElementById('rank').value.trim();
  const position = document.getElementById('position').value.trim();
  const unit = document.getElementById('unit').value.trim();
  
  if (!name || !rank || !position || !unit) {
    showToast('Vui lòng điền đầy đủ thông tin!', 'error');
    return false;
  }
  
  return true;
}

/* ===== CLEAR FORM ===== */
function clearForm() {
  document.getElementById('name').value = '';
  document.getElementById('rank').value = '';
  document.getElementById('position').value = '';
  document.getElementById('unit').value = '';
  document.getElementById('image').value = '';
  document.getElementById('fileName').textContent = 'Chọn ảnh';
  document.getElementById('imagePreview').classList.remove('active');
  document.getElementById('imagePreview').innerHTML = '';
}

/* ===== CANCEL REGISTER ===== */
async function cancelRegister() {
  if (!isRegistering || !pendingUser) {
    showToast('Hiện không có yêu cầu đăng ký nào đang chờ.', 'error');
    return;
  }

  // Reset trạng thái local
  isRegistering = false;
  pendingUser = null;

  try {
    await database.ref('/request/register').set(false);
  } catch (e) {
    console.error('Lỗi khi hủy cờ register:', e);
  }

  showStatus('Đã hủy đăng ký thẻ.', 'error');
  setTimeout(hideStatus, 3000);
}

/* ===== EDIT USER INFO ===== */
let editingUserId = null;
let editImageBase64 = null;

// Handle image change in edit modal
document.getElementById('editImage').addEventListener('change', async function (e) {
  const file = e.target.files[0];
  const fileName = document.getElementById('editFileName');
  const avatarImg = document.getElementById('editAvatar');
  const noAvatar = document.getElementById('editNoAvatar');

  if (file) {
    fileName.textContent = file.name;
    editImageBase64 = await readImage(file);
    avatarImg.src = editImageBase64;
    avatarImg.style.display = 'block';
    noAvatar.classList.remove('show');
  } else {
    fileName.textContent = 'Chọn ảnh mới (không bắt buộc)';
    editImageBase64 = null;
  }
});

async function openEditUserModal(uid) {
  const userSnapshot = await database.ref('/users/' + uid).once('value');
  const user = userSnapshot.val();

  if (!user) {
    showToast('Không tìm thấy thông tin người dùng!', 'error');
    return;
  }

  editingUserId = uid;
  editImageBase64 = null;

  document.getElementById('editCardId').textContent = user.card_id || uid;
  document.getElementById('editName').value = user.name || '';
  document.getElementById('editRank').value = user.rank || '';
  document.getElementById('editPosition').value = user.position || '';
  document.getElementById('editUnit').value = user.unit || '';
  document.getElementById('editFileName').textContent = 'Chọn ảnh mới (không bắt buộc)';
  document.getElementById('editImage').value = '';

  const avatarImg = document.getElementById('editAvatar');
  const noAvatar = document.getElementById('editNoAvatar');

  if (user.image) {
    avatarImg.src = user.image;
    avatarImg.style.display = 'block';
    noAvatar.classList.remove('show');
  } else {
    avatarImg.style.display = 'none';
    noAvatar.classList.add('show');
    noAvatar.textContent = user.name ? user.name.charAt(0).toUpperCase() : '?';
  }

  document.getElementById('editUserModal').classList.add('show');
}

function closeEditUserModal() {
  editingUserId = null;
  editImageBase64 = null;
  document.getElementById('editUserModal').classList.remove('show');
}

async function saveEditUser() {
  if (!editingUserId) return;

  const name = document.getElementById('editName').value.trim();
  const rank = document.getElementById('editRank').value.trim();
  const position = document.getElementById('editPosition').value.trim();
  const unit = document.getElementById('editUnit').value.trim();

  if (!name || !rank || !position || !unit) {
    showToast('Vui lòng điền đầy đủ thông tin!', 'error');
    return;
  }

  try {
    const userRef = database.ref('/users/' + editingUserId);
    const snapshot = await userRef.once('value');
    const current = snapshot.val() || {};

    const updated = {
      ...current,
      name,
      rank,
      position,
      unit
    };

    if (editImageBase64) {
      updated.image = editImageBase64;
    }

    await userRef.set(updated);

    showToast('Đã cập nhật thông tin người dùng!', 'success');
    closeEditUserModal();
  } catch (e) {
    console.error('Lỗi khi cập nhật người dùng:', e);
    showToast('Có lỗi xảy ra khi lưu thay đổi!', 'error');
  }
}

/* ===== START REGISTER ===== */
async function startRegister() {
  if (isRegistering) {
    showToast('Đang trong quá trình đăng ký, vui lòng đợi!', 'error');
    return;
  }
  
  if (!validateForm()) return;
  
  const imgFile = document.getElementById('image').files[0];
  const imgBase64 = imgFile ? await readImage(imgFile) : "";

  pendingUser = {
    name: document.getElementById('name').value.trim(),
    rank: document.getElementById('rank').value.trim(),
    position: document.getElementById('position').value.trim(),
    unit: document.getElementById('unit').value.trim(),
    image: imgBase64,
    registeredAt: new Date().toISOString()
  };

  isRegistering = true;
  
  // Set register request
  await database.ref('/request/register').set(true);
  
  showStatus('🔄 Đang chờ quẹt thẻ RFID...', 'waiting');
  
  // Auto timeout after 60 seconds
  setTimeout(() => {
    if (isRegistering && pendingUser) {
      isRegistering = false;
      pendingUser = null;
      database.ref('/request/register').set(false);
      showStatus('⏱️ Hết thời gian chờ. Vui lòng thử lại!', 'error');
      setTimeout(hideStatus, 5000);
    }
  }, 60000);
}

/* ===== REALTIME: WATCH NEW CARD FOR REGISTRATION ===== */
let knownCards = {};

async function handleCardForRegistration(uid) {
  // Chỉ xử lý khi đang ở trạng thái chờ đăng ký và đã có thông tin người dùng
  if (!pendingUser || !isRegistering) return;

  try {
    await database.ref('/users/' + uid).set({
      card_id: uid,
      ...pendingUser
    });

    // Tắt cờ request đăng ký trên Firebase để phần cứng biết đã xong
    await database.ref('/request/register').set(false);

    // Thông báo thành công
    showStatus('✅ Đăng ký thành công!', 'success');
    showToast(`Đã đăng ký thẻ cho ${pendingUser.name}!`, 'success');

    // Reset form
    clearForm();

    pendingUser = null;
    isRegistering = false;

    // Ẩn status sau 3s
    setTimeout(hideStatus, 3000);
  } catch (error) {
    console.error('Lỗi khi đăng ký:', error);
    showStatus('❌ Có lỗi xảy ra. Vui lòng thử lại!', 'error');
    showToast('Lỗi khi đăng ký thẻ!', 'error');
    isRegistering = false;
  }
}

// Lắng nghe khi có thẻ mới được thêm (lần đầu)
database.ref('/rfid_cards').on('child_added', async (snapshot) => {
  const uid = snapshot.key;

  // Đánh dấu là đã biết để sau này phân biệt
  if (!knownCards[uid]) {
    knownCards[uid] = true;
  }

  await handleCardForRegistration(uid);
});

// Lắng nghe khi phần cứng ghi lại lên cùng UID (child_changed) – dùng cho trường hợp thẻ đã tồn tại
database.ref('/rfid_cards').on('child_changed', async (snapshot) => {
  const uid = snapshot.key;
  await handleCardForRegistration(uid);
});

/* ===== DELETE USER ===== */
let userToDelete = null;

function openDeleteModal(uid, name, rank, unit) {
  userToDelete = uid;
  document.getElementById('deleteUserName').textContent = name;
  document.getElementById('deleteUserDetails').textContent = `${rank} - ${unit}`;
  document.getElementById('deleteModal').classList.add('show');
}

function closeDeleteModal() {
  userToDelete = null;
  document.getElementById('deleteModal').classList.remove('show');
}

async function confirmDelete() {
  if (!userToDelete) return;
  
  try {
    // Delete from /users
    await database.ref('/users/' + userToDelete).remove();
    
    // Delete from /rfid_cards
    await database.ref('/rfid_cards/' + userToDelete).remove();
    
    // Remove from knownCards
    delete knownCards[userToDelete];
    
    // Set delete request for Arduino to reload
    await database.ref('/request/delete').set(true);
    
    // Success notification
    showToast('Đã xóa thành công!', 'success');
    
    // Close modal
    closeDeleteModal();
    
  } catch (error) {
    console.error('Lỗi khi xóa:', error);
    showToast('Có lỗi xảy ra khi xóa!', 'error');
  }
}

// Close modal when clicking outside
document.addEventListener('click', function(e) {
  const modal = document.getElementById('deleteModal');
  if (e.target === modal) {
    closeDeleteModal();
  }
});

// Close modal with ESC key
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    closeDeleteModal();
  }
});

/* ===== REALTIME: LOAD USERS ===== */
function renderUsers(users) {
  const tbody = document.getElementById('userTableBody');
  const userCount = document.getElementById('userCount');
  
  if (!users || Object.keys(users).length === 0) {
    tbody.innerHTML = `
      <tr class="loading-row">
        <td colspan="7">
          <p>Chưa có người dùng nào được đăng ký</p>
        </td>
      </tr>
    `;
    userCount.textContent = '0';
    return;
  }
  
  let html = '';
  let count = 0;
  
  // Convert to array and sort by registeredAt (newest first)
  const usersArray = Object.entries(users)
    .map(([uid, data]) => ({ uid, ...data }))
    .sort((a, b) => {
      const dateA = new Date(a.registeredAt || 0);
      const dateB = new Date(b.registeredAt || 0);
      return dateB - dateA;
    });
  
  usersArray.forEach(u => {
    count++;
    const avatar = u.image 
      ? `<img src="${u.image}" alt="${u.name}" class="user-avatar">`
      : `<div class="no-avatar">${u.name ? u.name.charAt(0).toUpperCase() : '?'}</div>`;
    
    const shortCardId = u.card_id ? u.card_id.substring(0, 8).toUpperCase() : 'N/A';
    
    html += `
      <tr>
        <td>${avatar}</td>
        <td><strong>${u.name || 'N/A'}</strong></td>
        <td>${u.rank || 'N/A'}</td>
        <td>${u.position || 'N/A'}</td>
        <td>${u.unit || 'N/A'}</td>
        <td><span class="card-id">${shortCardId}</span></td>
        <td>
          <div class="action-buttons">
            <button class="btn-edit-user" onclick="openEditUserModal('${u.uid}')">
              <i class="fas fa-pen"></i> Sửa
            </button>
            <button class="btn-delete-user" onclick="openDeleteModal('${u.uid}', '${(u.name || 'N/A').replace(/'/g, "\\'")}', '${(u.rank || 'N/A').replace(/'/g, "\\'")}', '${(u.unit || 'N/A').replace(/'/g, "\\'")}')">
              <i class="fas fa-trash"></i> Xóa
            </button>
          </div>
        </td>
      </tr>
    `;
  });
  
  tbody.innerHTML = html;
  userCount.textContent = count;
}

// Listen to users in realtime
database.ref('/users').on('value', (snapshot) => {
  renderUsers(snapshot.val());
  allUsers = snapshot.val() || {};
});

/* ===== TAB SWITCHING ===== */
function switchTab(tab) {
  const registerTab = document.getElementById('registerTab');
  const logsTab = document.getElementById('logsTab');
  const tabBtns = document.querySelectorAll('.tab-btn');
  
  if (tab === 'register') {
    registerTab.style.display = 'grid';
    logsTab.style.display = 'none';
    tabBtns[0].classList.add('active');
    tabBtns[1].classList.remove('active');
  } else {
    registerTab.style.display = 'none';
    logsTab.style.display = 'block';
    tabBtns[0].classList.remove('active');
    tabBtns[1].classList.add('active');
  }
}

/* ===== DATETIME DISPLAY ===== */
function updateDateTime() {
  const now = new Date();
  
  // Format date: Thứ, DD/MM/YYYY
  const days = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
  const day = days[now.getDay()];
  const date = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  
  document.getElementById('currentDate').textContent = `${day}, ${date}/${month}/${year}`;
  
  // Format time: HH:MM:SS
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  document.getElementById('currentTime').textContent = `${hours}:${minutes}:${seconds}`;
}

// Update every second
setInterval(updateDateTime, 1000);
updateDateTime();

/* ===== ACCESS LOGS - Track entry/exit ===== */
let lastAccessStatus = {}; // Track last status for each user
let processedLogs = {}; // Track processed logs to avoid duplicates

// Listen to access logs from Arduino (realtime)
database.ref('/access_logs').on('child_added', async (snapshot) => {
  const logKey = snapshot.key; // e.g. "2025-01-15_22-31-05"
  const logData = snapshot.val(); // { uid: "A1B2C3D4", time: "2025-01-15 22:31:05" }
  
  // Skip if already processed
  if (processedLogs[logKey]) return;
  processedLogs[logKey] = true;
  
  const uid = logData.uid;
  const timestamp = logData.time;
  
  // Check if user exists
  const userSnapshot = await database.ref('/users/' + uid).once('value');
  const user = userSnapshot.val();
  
  if (user) {
    // Determine status: alternate between 'in' and 'out'
    const currentStatus = lastAccessStatus[uid] === 'in' ? 'out' : 'in';
    lastAccessStatus[uid] = currentStatus;
    
    // Show notification
    const statusText = currentStatus === 'in' ? '🟢 Vào' : '🟠 Ra';
    showToast(`${user.name} - ${statusText}`, 'success');
  }
});

/* ===== RENDER ACCESS LOGS ===== */
let allLogs = [];
let allUsers = {}; // Cache all users

// Load all users once and keep in cache
database.ref('/users').on('value', (snapshot) => {
  allUsers = snapshot.val() || {};
});

async function renderLogs(logs) {
  const tbody = document.getElementById('logsTableBody');
  const logsCount = document.getElementById('logsCount');
  
  if (!logs || logs.length === 0) {
    tbody.innerHTML = `
      <tr class="loading-row">
        <td colspan="8">
          <p>Chưa có lịch sử ra vào</p>
        </td>
      </tr>
    `;
    logsCount.textContent = '0';
    return;
  }
  
  // Group logs by user
  const userLogs = {};
  
  logs.forEach(log => {
    const uid = log.uid;
    if (!userLogs[uid]) {
      userLogs[uid] = [];
    }
    userLogs[uid].push(log);
  });
  
  // Process each user's logs
  const userSummaries = [];
  
  for (const uid in userLogs) {
    const userLogsList = userLogs[uid];
    const user = allUsers[uid] || null;
    
    // Sort by time (oldest first)
    userLogsList.sort((a, b) => {
      const timeA = a.time || '';
      const timeB = b.time || '';
      return timeA.localeCompare(timeB);
    });
    
    // Find last IN and last OUT
    let lastIn = null;
    let lastOut = null;
    let currentStatus = null;
    
    userLogsList.forEach((log, index) => {
      const isIn = (index + 1) % 2 === 1; // Odd = in, Even = out
      if (isIn) {
        lastIn = log.time;
        currentStatus = 'in';
      } else {
        lastOut = log.time;
        currentStatus = 'out';
      }
    });
    
    const shortCardId = (user && user.card_id) ? user.card_id.substring(0, 8).toUpperCase() : uid.substring(0, 8).toUpperCase();
    
    userSummaries.push({
      uid: uid,
      name: user ? user.name : 'ĐÃ XÓA THẺ',
      cardId: shortCardId,
      lastIn: lastIn,
      lastOut: lastOut,
      currentStatus: currentStatus,
      totalCount: userLogsList.length,
      lastTime: userLogsList[userLogsList.length - 1].time // For sorting
    });
  }
  
  // Sort by last activity (newest first)
  userSummaries.sort((a, b) => b.lastTime.localeCompare(a.lastTime));
  
  let html = '';
  
  userSummaries.forEach((summary, index) => {
    const statusClass = summary.currentStatus;
    const statusText = summary.currentStatus === 'in' ? 'Đang trong' : 'Đã ra';
    
    // Format time display
    const formatTime = (timeStr) => {
      if (!timeStr) return '-';
      const [datePart, timePart] = timeStr.split(' ');
      return `${timePart}<br><small>${datePart}</small>`;
    };
    
    html += `
      <tr class="log-row">
        <td><strong>${index + 1}</strong></td>
        <td><span class="card-id">${summary.cardId}</span></td>
        <td><a class="clickable-name" onclick="showUserDetail('${summary.uid}')">${summary.name}</a></td>
        <td>${formatTime(summary.lastIn)}</td>
        <td>${formatTime(summary.lastOut)}</td>
        <td><span class="status-badge ${statusClass}">${statusText}</span></td>
        <td><strong>${summary.totalCount}</strong> lần</td>
        <td>
          <div class="action-buttons">
            <button class="btn-view-detail" onclick="showLogHistory('${summary.uid}')">
              <i class="fas fa-history"></i> Lịch sử
            </button>
            <button class="btn-delete-log" onclick="deleteUserLogs('${summary.uid}', '${summary.name.replace(/'/g, "\\'")}')">
              <i class="fas fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  });
  
  tbody.innerHTML = html;
  logsCount.textContent = userSummaries.length;
}

// Listen to access logs in realtime
database.ref('/access_logs').on('value', (snapshot) => {
  const logsObj = snapshot.val();
  
  if (logsObj) {
    // Convert to array: { "2025-01-15_22-31-05": { uid: "...", time: "..." } }
    allLogs = Object.entries(logsObj).map(([key, data]) => ({ 
      id: key, 
      uid: data.uid,
      time: data.time 
    }));
  } else {
    allLogs = [];
  }
  
  renderLogs(allLogs);
});

/* ===== SHOW LOG HISTORY DETAIL ===== */
function showLogHistory(uid) {
  const user = allUsers[uid] || {};
  const userLogsList = allLogs.filter(log => log.uid === uid);
  
  if (userLogsList.length === 0) {
    showToast('Không có lịch sử!', 'error');
    return;
  }
  
  // Set user info
  document.getElementById('historyUserName').textContent = user.name || 'N/A';
  document.getElementById('historyUserCard').textContent = `Thẻ: ${user.card_id || uid}`;
  
  // Sort by time (oldest first)
  userLogsList.sort((a, b) => {
    const timeA = a.time || '';
    const timeB = b.time || '';
    return timeA.localeCompare(timeB);
  });
  
  // Render history table
  let html = '';
  userLogsList.forEach((log, index) => {
    const isIn = (index + 1) % 2 === 1;
    const statusClass = isIn ? 'in' : 'out';
    const statusText = isIn ? 'Vào' : 'Ra';
    
    const [datePart, timePart] = log.time.split(' ');
    
    html += `
      <tr>
        <td><strong>${index + 1}</strong></td>
        <td><span class="status-badge ${statusClass}">${statusText}</span></td>
        <td><strong>${timePart}</strong></td>
        <td>${datePart}</td>
      </tr>
    `;
  });
  
  document.getElementById('historyTableBody').innerHTML = html;
  document.getElementById('logHistoryModal').classList.add('show');
}

function closeLogHistoryModal() {
  document.getElementById('logHistoryModal').classList.remove('show');
}

/* ===== DELETE USER LOGS ===== */
async function deleteUserLogs(uid, userName) {
  const confirm = window.confirm(`Bạn có chắc muốn xóa toàn bộ lịch sử của ${userName}?\n\nHành động này không thể hoàn tác!`);
  
  if (!confirm) return;
  
  try {
    // Get all log keys for this user
    const logsToDelete = allLogs.filter(log => log.uid === uid);
    
    if (logsToDelete.length === 0) {
      showToast('Không có log nào để xóa!', 'error');
      return;
    }
    
    // Delete each log
    const deletePromises = logsToDelete.map(log => 
      database.ref('/access_logs/' + log.id).remove()
    );
    
    await Promise.all(deletePromises);
    
    showToast(`Đã xóa ${logsToDelete.length} bản ghi của ${userName}!`, 'success');
    
  } catch (error) {
    console.error('Lỗi khi xóa logs:', error);
    showToast('Có lỗi xảy ra khi xóa!', 'error');
  }
}

/* ===== FILTER LOGS ===== */
function filterLogs() {
  const filterDate = document.getElementById('filterDate').value;
  const searchName = document.getElementById('searchName').value.toLowerCase();
  
  let filtered = [...allLogs];
  
  // Filter by date
  if (filterDate) {
    filtered = filtered.filter(log => {
      const logDate = log.time ? log.time.split(' ')[0] : ''; // Extract date part
      return logDate === filterDate;
    });
  }
  
  // Filter by name
  if (searchName) {
    filtered = filtered.filter(log => {
      const user = allUsers[log.uid] || {};
      return user.name && user.name.toLowerCase().includes(searchName);
    });
  }
  
  renderLogs(filtered);
}

function clearFilter() {
  document.getElementById('filterDate').value = '';
  document.getElementById('searchName').value = '';
  renderLogs(allLogs);
}

/* ===== EXPORT LOGS TO CSV (EXCEL) ===== */
function exportLogsToCSV() {
  if (!allLogs || allLogs.length === 0) {
    showToast('Không có dữ liệu để xuất!', 'error');
    return;
  }

  // CSV header
  const header = [
    'UID',
    'So the',
    'Ho ten',
    'Cap bac',
    'Chuc vu',
    'Don vi',
    'Trang thai',
    'Thoi gian',
    'Ngay'
  ];

  const rows = [header];

  // Sort logs by time
  const sorted = [...allLogs].sort((a, b) => {
    const timeA = a.time || '';
    const timeB = b.time || '';
    return timeA.localeCompare(timeB);
  });

  // Build rows
  sorted.forEach((log, index) => {
    const uid = log.uid;
    const user = allUsers[uid] || {};

    const [datePart, timePart] = (log.time || '').split(' ');

    // Determine status based on order for this uid
    const userLogs = sorted.filter(l => l.uid === uid);
    const pos = userLogs.findIndex(l => l.id === log.id);
    const isIn = (pos + 1) % 2 === 1;
    const statusText = isIn ? 'Vao' : 'Ra';

    const row = [
      uid,
      user.card_id || uid,
      user.name || '',
      user.rank || '',
      user.position || '',
      user.unit || '',
      statusText,
      timePart || log.time || '',
      datePart || ''
    ];

    rows.push(row);
  });

  // Convert to CSV string
  const csvContent = rows
    .map(r => r.map(value => `"${String(value).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  const now = new Date();
  const ts = now.toISOString().replace(/[:T]/g, '-').split('.')[0];
  a.href = url;
  a.download = `access_logs_${ts}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast('Đã xuất file CSV (mở bằng Excel).', 'success');
}

/* ===== USER DETAIL MODAL ===== */
async function showUserDetail(uid) {
  const userSnapshot = await database.ref('/users/' + uid).once('value');
  const user = userSnapshot.val();
  
  if (!user) {
    showToast('Không tìm thấy thông tin người dùng!', 'error');
    return;
  }
  
  // Fill modal with user data
  document.getElementById('detailCardId').textContent = user.card_id || 'N/A';
  document.getElementById('detailName').textContent = user.name || 'N/A';
  document.getElementById('detailRank').textContent = user.rank || 'N/A';
  document.getElementById('detailPosition').textContent = user.position || 'N/A';
  document.getElementById('detailUnit').textContent = user.unit || 'N/A';
  
  if (user.registeredAt) {
    const regDate = new Date(user.registeredAt);
    document.getElementById('detailRegistered').textContent = 
      regDate.toLocaleString('vi-VN', { 
        year: 'numeric', 
        month: '2-digit', 
        day: '2-digit', 
        hour: '2-digit', 
        minute: '2-digit' 
      });
  } else {
    document.getElementById('detailRegistered').textContent = 'N/A';
  }
  
  // Handle image
  const avatarImg = document.getElementById('detailAvatar');
  const noAvatar = document.getElementById('detailNoAvatar');
  
  if (user.image) {
    avatarImg.src = user.image;
    avatarImg.style.display = 'block';
    noAvatar.classList.remove('show');
  } else {
    avatarImg.style.display = 'none';
    noAvatar.classList.add('show');
    noAvatar.textContent = user.name ? user.name.charAt(0).toUpperCase() : '?';
  }
  
  // Show modal
  document.getElementById('userDetailModal').classList.add('show');
}

function closeUserDetailModal() {
  document.getElementById('userDetailModal').classList.remove('show');
}

// Close modals with ESC or outside click
document.addEventListener('click', function(e) {
  const userDetailModal = document.getElementById('userDetailModal');
  const logHistoryModal = document.getElementById('logHistoryModal');
  const editUserModal = document.getElementById('editUserModal');
  
  if (e.target === userDetailModal) {
    closeUserDetailModal();
  }
  
  if (e.target === logHistoryModal) {
    closeLogHistoryModal();
  }

  if (e.target === editUserModal) {
    closeEditUserModal();
  }
});

document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    closeUserDetailModal();
    closeLogHistoryModal();
    closeEditUserModal();
  }
});

/* ===== INITIALIZE ===== */
console.log('🚀 Hệ thống đã sẵn sàng!');
console.log('📡 Đang lắng nghe thay đổi realtime từ Firebase...');
