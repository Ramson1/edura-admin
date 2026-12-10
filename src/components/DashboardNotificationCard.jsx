import React, { useState, useEffect } from "react";
import {
  RiBellLine,
  RiCalendarCheckLine,
  RiMoneyDollarCircleLine,
  RiComputerLine,
  RiBarChart2Line,
  RiDraftLine,
  RiBookOpenLine,
  RiArchiveStackLine,
  RiCloseLine,
  RiArrowRightLine,
  RiCustomerService2Line
} from "react-icons/ri";
import { supabase } from "../supabaseClient";

/**
 * DashboardNotificationCard - A unique notification card for the dashboard page.
 * Shows notification count, bell icon, and list of notifications.
 * Clicking a notification navigates to the section and removes it from the list.
 */
const DashboardNotificationCard = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [counts, setCounts] = useState({
    enquiries: 0,
    attendance: 0,
    payments: 0,
    cbt: 0,
    results: 0,
    lessons: 0,
    notes: 0,
    submissions: 0
  });

  // Fetch all notification sources
  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const results = await Promise.allSettled([
        // Enquiries & Admissions
        supabase.from('edura_enquiries').select('id, name, email, phone, message, created_at').in('status', ['new', 'in_progress']).limit(20),
        // Attendance
        supabase.from('edura_staff_attendance').select('id, staff_name, role, date, check_in_time, created_at').order('created_at', { ascending: false }).limit(20),
        // Payments (using edura_paymentsinfo)
        supabase.from('edura_paymentsinfo').select('id, name, class, date, amountpaid, paymentdescription, status').eq('status', 'pending').limit(20),
        // CBT Questions (using edura_cbt_completion and edura_cbt_essay)
        supabase.from('edura_cbt_completion').select('id, subject, class, purpose, created_at').limit(20),
        supabase.from('edura_cbt_essay').select('id, subject, class, purpose, created_at').limit(20),
        // Results
        supabase.from('edura_result_history').select('id, student_name, class, subject, score, created_at').order('created_at', { ascending: false }).limit(20),
        // Lesson Plans
        supabase.from('edura_lesson_plans').select('id, class, subject, week, created_at').order('created_at', { ascending: false }).limit(20),
        // Notes
        supabase.from('edura_notes').select('id, class, subject, title, created_at').order('created_at', { ascending: false }).limit(20),
        // Assignment Submissions
        supabase.from('edura_assignment_submissions').select('id, assignment_id, student_name, status, created_at').eq('status', 'submitted').limit(20)
      ]);

      const processed = [];
      const newCounts = {
        enquiries: 0,
        attendance: 0,
        payments: 0,
        cbt: 0,
        results: 0,
        lessons: 0,
        notes: 0,
        submissions: 0
      };

      // Enquiries/Admissions
      if (results[0].status === 'fulfilled' && results[0].value.data) {
        newCounts.enquiries = results[0].value.data.length;
        results[0].value.data.forEach(item => processed.push({
          type: 'enquiries',
          title: `New enquiry from ${item.name}`,
          subtitle: `${item.email} - ${new Date(item.created_at).toLocaleDateString()}`,
          path: '/enquiries',
          id: item.id,
          icon: 'enquiries'
        }));
      }

      // Attendance
      if (results[1].status === 'fulfilled' && results[1].value.data) {
        newCounts.attendance = results[1].value.data.length;
        results[1].value.data.forEach(item => processed.push({
          type: 'attendance',
          title: `${item.staff_name} checked in`,
          subtitle: `${item.role || 'Staff'} · ${item.date ? new Date(item.date).toLocaleDateString() : item.check_in_time ? new Date(item.check_in_time).toLocaleDateString() : 'Recent check-in'}`,
          path: '/attendance',
          id: item.id,
          icon: 'attendance'
        }));
      }

      // Payments
      if (results[2].status === 'fulfilled' && results[2].value.data) {
        newCounts.payments = results[2].value.data.length;
        results[2].value.data.forEach(item => processed.push({
          type: 'payments',
          title: `Payment pending: ${item.name || 'Unknown student'}`,
          subtitle: `${item.amountpaid ? `₦${Number(item.amountpaid).toLocaleString()} · ` : ''}${item.class || 'No class'} · ${item.paymentdescription || item.status || 'pending'}`,
          path: '/payments',
          id: item.id,
          icon: 'payments'
        }));
      }

      // CBT Completion
      if (results[3].status === 'fulfilled' && results[3].value.data) {
        newCounts.cbt += results[3].value.data.length;
        results[3].value.data.forEach(item => processed.push({
          type: 'cbt',
          title: `New CBT set: ${item.subject} (${item.class})`,
          subtitle: `Purpose: ${item.purpose}`,
          path: '/CBTQuestions',
          id: item.id,
          icon: 'cbt'
        }));
      }

      // CBT Essay
      if (results[4].status === 'fulfilled' && results[4].value.data) {
        newCounts.cbt += results[4].value.data.length;
        results[4].value.data.forEach(item => processed.push({
          type: 'cbt',
          title: `New Essay CBT: ${item.subject} (${item.class})`,
          subtitle: `Purpose: ${item.purpose}`,
          path: '/CBTQuestions',
          id: item.id,
          icon: 'cbt'
        }));
      }

      // Results
      if (results[5].status === 'fulfilled' && results[5].value.data) {
        newCounts.results = results[5].value.data.length;
        results[5].value.data.forEach(item => processed.push({
          type: 'results',
          title: `${item.student_name} - ${item.subject} result`,
          subtitle: `Class: ${item.class} - Score: ${item.score}%`,
          path: '/result',
          id: item.id,
          icon: 'results'
        }));
      }

      // Lesson Plans
      if (results[6].status === 'fulfilled' && results[6].value.data) {
        newCounts.lessons = results[6].value.data.length;
        results[6].value.data.forEach(item => processed.push({
          type: 'lessons',
          title: `New lesson plan: ${item.subject} - ${item.class}`,
          subtitle: `Week ${item.week}`,
          path: '/lesson_plans',
          id: item.id,
          icon: 'lessons'
        }));
      }

      // Notes
      if (results[7].status === 'fulfilled' && results[7].value.data) {
        newCounts.notes = results[7].value.data.length;
        results[7].value.data.forEach(item => processed.push({
          type: 'notes',
          title: `New note: ${item.title}`,
          subtitle: `Class: ${item.class} - Subject: ${item.subject}`,
          path: '/notes',
          id: item.id,
          icon: 'notes'
        }));
      }

      // Submissions (index 8 now, was 9)
      if (results[8].status === 'fulfilled' && results[8].value.data) {
        newCounts.submissions = results[8].value.data.length;
        results[8].value.data.forEach(item => processed.push({
          type: 'submissions',
          title: `Submission pending: ${item.student_name}`,
          subtitle: `Assignment: ${item.assignment_id}`,
          path: '/assignment_submissions',
          id: item.id,
          icon: 'submissions'
        }));
      }

      setNotifications(processed);
      setCounts(newCounts);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching notifications:', error);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    // Refresh every 30 seconds
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  const getIcon = (type) => {
    const icons = {
      enquiries: RiCustomerService2Line,
      attendance: RiCalendarCheckLine,
      payments: RiMoneyDollarCircleLine,
      cbt: RiComputerLine,
      results: RiBarChart2Line,
      lessons: RiDraftLine,
      notes: RiBookOpenLine,
      submissions: RiArchiveStackLine
    };
    return icons[type] || RiBellLine;
  };

  // Update database when dismissing a notification
  const updateNotificationInDb = async (type, id) => {
    try {
      switch (type) {
                case 'enquiries':
          await supabase.from('edura_enquiries').update({ status: 'resolved' }).eq('id', id);
          break;
        case 'payments':
          await supabase.from('edura_paymentsinfo').update({ status: 'viewed' }).eq('id', id);
          break;
        case 'cbt':
          // CBT sets don't have a viewed status, but we could add a viewed field or skip
          // For now, we'll skip DB update for CBT as it's informational
          break;
                case 'submissions':
          await supabase.from('edura_assignment_submissions').update({ status: 'reviewed' }).eq('id', id);
          break;
        // attendance, results, lessons, notes - informational, no status to update
        default:
          break;
      }
    } catch (error) {
      console.error('Error updating notification in database:', error);
    }
  };

  const handleNotificationClick = (path, index, item) => {
    // Update database first
    if (item && item.id && item.type) {
      updateNotificationInDb(item.type, item.id);
    }
    // Remove the notification from local state
    setNotifications(prev => prev.filter((_, i) => i !== index));
    // Navigate to the relevant page
    if (typeof window !== 'undefined') {
      window.location.href = path;
    }
  };

  const totalCount = Object.values(counts).reduce((sum, val) => sum + val, 0);

  const typeLabels = {
    enquiries: 'Enquiries',
    attendance: 'Attendance',
    payments: 'Payments',
    cbt: 'CBT',
    results: 'Results',
    lessons: 'Lesson plans',
    notes: 'E-notes',
    submissions: 'Submissions',
  };

  // No notifications is a clean state: leave the dashboard uncluttered.
  if (totalCount === 0 && !loading) {
    return null;
  }

  return (
    <section className="dash-notifications" aria-label="Notifications">
      <div className="dash-notifications-head">
        <div className="dash-notifications-title">
          <span className="dash-notifications-bell">
            <RiBellLine />
            {totalCount > 0 && (
              <span className="dash-notifications-count">{totalCount > 99 ? '99+' : totalCount}</span>
            )}
          </span>
          <div>
            <h3>Notifications</h3>
            <p>
              {totalCount > 0
                ? `${totalCount} new item${totalCount === 1 ? '' : 's'} across the school`
                : 'All caught up'}
            </p>
          </div>
        </div>

        {totalCount > 0 && (
          <div className="dash-notifications-chips">
            {Object.entries(counts)
              .filter(([, value]) => value > 0)
              .map(([type, value]) => (
                <span key={type} className={`dash-notification-chip tone-${type}`}>
                  {typeLabels[type] || type} <strong>{value}</strong>
                </span>
              ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="dash-notifications-state">
          <span className="dash-notifications-spinner" />
          <span>Checking for new activity…</span>
        </div>
      ) : notifications.length === 0 ? (
        <div className="dash-notifications-state">
          <RiBellLine />
          <span>No new notifications</span>
        </div>
      ) : (
        <div className="dash-notifications-list">
          {notifications.map((item, index) => (
            <article
              key={`${item.type}-${item.id}-${index}`}
              className={`dash-notification-item tone-${item.type}`}
              onClick={() => handleNotificationClick(item.path, index, item)}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  handleNotificationClick(item.path, index, item);
                }
              }}
            >
              <span className="dash-notification-icon">
                {React.createElement(getIcon(item.type), { style: { fontSize: '1rem' } })}
              </span>
              <div className="dash-notification-copy">
                <strong>{item.title}</strong>
                <span>{item.subtitle}</span>
              </div>
              <span className="dash-notification-action">
                <RiArrowRightLine />
              </span>
              <button
                type="button"
                className="dash-notification-dismiss"
                onClick={(event) => {
                  event.stopPropagation();
                  handleNotificationClick(item.path, index, item);
                }}
                aria-label="Dismiss notification"
              >
                <RiCloseLine />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

export default DashboardNotificationCard;
