
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import API_URL from '../config/api';
import './CustomerNotificationBell.css';

function CustomerNotificationBell() {
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  const token = sessionStorage.getItem('shipnextToken');

  const fetchNotifications = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/notifications/me`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) return;

      const data = await response.json();

      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (error) {
      console.error('Customer notification error:', error);
    }
  };

  useEffect(() => {
    if (!token) return;

    fetchNotifications();

    const interval = setInterval(fetchNotifications, 30000);

    return () => clearInterval(interval);
  }, [token]);

  const markAsRead = async (id) => {
    try {
      const response = await fetch(
        `${API_URL}/api/notifications/${id}/read`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        await fetchNotifications();
      }
    } catch (error) {
      console.error('Mark notification read error:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/notifications/read-all`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        await fetchNotifications();
      }
    } catch (error) {
      console.error('Mark all notifications error:', error);
    }
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.isRead) {
      await markAsRead(notification.id);
    }

    setIsOpen(false);

    if (notification.link) {
      navigate(notification.link);
    }
  };

  return (
    <div className="customer-notification-wrapper">
      <button
        type="button"
        className="customer-notification-bell"
        title="Notifications"
        onClick={() => {
          const nextState = !isOpen;
          setIsOpen(nextState);

          if (nextState) {
            fetchNotifications();
          }
        }}
      >
        <Bell size={20} />

        {unreadCount > 0 && (
          <span className="customer-notification-count">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="customer-notification-dropdown">
          <div className="customer-notification-header">
            <div>
              <strong>Notifications</strong>
              <small>
                {unreadCount} unread notification(s)
              </small>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                className="customer-notification-read-all"
                onClick={markAllAsRead}
              >
                <CheckCheck size={15} />
                Mark all as read
              </button>
            )}
          </div>

          <div className="customer-notification-list">
            {notifications.length === 0 ? (
              <p className="customer-no-notifications">
                No notifications yet.
              </p>
            ) : (
              notifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  className={`customer-notification-item ${
                    notification.isRead ? 'read' : 'unread'
                  }`}
                  onClick={() =>
                    handleNotificationClick(notification)
                  }
                >
                  <strong>{notification.title}</strong>

                  <span>{notification.message}</span>

                  <small>
                    {new Date(
                      notification.createdAt
                    ).toLocaleString()}
                  </small>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default CustomerNotificationBell;
