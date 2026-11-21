import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  AlertTriangle,
} from 'lucide-react';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isToday,
} from 'date-fns';
import clsx from 'clsx';
import { useGetMyTasksQuery } from '../../../services/api';
import { openModal, openTaskDrawer } from '../../../features/ui/uiSlice';
import { isTaskOverdue } from '../../../utils';
import Button from '../../../components/ui/Button/Button';
import styles from './CalendarPage.module.css';

export const CalendarPage = () => {
  const dispatch = useDispatch();
  const currentWorkspaceId = useSelector((state) => state.auth.currentWorkspaceId);

  const [currentDate, setCurrentDate] = useState(new Date());

  const { data: tasksData } = useGetMyTasksQuery(
    { workspaceId: currentWorkspaceId },
    { skip: !currentWorkspaceId }
  );
  const tasks = tasksData?.data || [];

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = [];
  let day = startDate;

  while (day <= endDate) {
    days.push(day);
    day = addDays(day, 1);
  }

  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const goToToday = () => setCurrentDate(new Date());

  const handleDayClick = (selectedDay) => {
    dispatch(
      openModal({
        modal: 'createTask',
        data: { dueDate: format(selectedDay, 'yyyy-MM-dd') },
      })
    );
  };

  const isTaskOnDay = (dueDate, targetDay) => {
    if (!dueDate) return false;
    const targetStr = format(targetDay, 'yyyy-MM-dd');
    if (typeof dueDate === 'string' && dueDate.slice(0, 10) === targetStr) {
      return true;
    }
    try {
      return isSameDay(new Date(dueDate), targetDay);
    } catch {
      return false;
    }
  };

  const getPriorityClass = (priority, status) => {
    if (status === 'completed') return styles.completedTask;
    switch (priority) {
      case 'urgent':
        return styles.urgentPriority;
      case 'high':
        return styles.highPriority;
      case 'medium':
        return styles.mediumPriority;
      default:
        return styles.lowPriority;
    }
  };

  const getStatusDotColor = (status) => {
    switch (status) {
      case 'completed':
        return '#10B981';
      case 'in-progress':
        return 'var(--cw-primary-purple)';
      case 'in-review':
        return '#F59E0B';
      default:
        return '#9CA3AF';
    }
  };

  return (
    <div className={styles.calendarContainer}>
      {/* Header & Controls */}
      <div className={styles.headerRow}>
        <div className={styles.titleArea}>
          <h1 className={styles.title}>Delivery Calendar</h1>
          <p className={styles.subTitle}>
            Track deadlines, sprint milestones, and scheduled releases.
          </p>
        </div>

        <div className={styles.controlsArea}>
          <Button variant="outline" size="sm" onClick={goToToday}>
            Today
          </Button>

          <div className={styles.monthNav}>
            <button
              type="button"
              onClick={prevMonth}
              className={styles.navArrowBtn}
              title="Previous Month"
              aria-label="Previous Month"
            >
              <ChevronLeft size={16} />
            </button>
            <span className={styles.monthLabel}>
              {format(currentDate, 'MMMM yyyy')}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className={styles.navArrowBtn}
              title="Next Month"
              aria-label="Next Month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
            onClick={() => dispatch(openModal({ modal: 'createTask' }))}
          >
            Create Task
          </Button>
        </div>
      </div>

      {/* Calendar Month Grid Card */}
      <div className={styles.calendarCard}>
        {/* Days of week header (7 strictly equal columns) */}
        <div className={styles.weekdaysHeader}>
          <span className={styles.weekdayCell}>Sun</span>
          <span className={styles.weekdayCell}>Mon</span>
          <span className={styles.weekdayCell}>Tue</span>
          <span className={styles.weekdayCell}>Wed</span>
          <span className={styles.weekdayCell}>Thu</span>
          <span className={styles.weekdayCell}>Fri</span>
          <span className={styles.weekdayCell}>Sat</span>
        </div>

        {/* Calendar Cells Grid (7 strictly equal columns) */}
        <div className={styles.daysGrid}>
          {days.map((cellDay, idx) => {
            const isCurrentMonth = isSameMonth(cellDay, monthStart);
            const isCurrentDay = isToday(cellDay);
            const dayTasks = tasks.filter((t) => isTaskOnDay(t.dueDate, cellDay));

            return (
              <div
                key={idx}
                onClick={() => handleDayClick(cellDay)}
                className={clsx(
                  styles.dayCell,
                  !isCurrentMonth && styles.dayCellOtherMonth,
                  isCurrentDay && styles.dayCellToday
                )}
                title={`Click to add task on ${format(cellDay, 'MMM d, yyyy')}`}
              >
                {/* Cell Header with Date Number & Quick-Add */}
                <div className={styles.cellHeader}>
                  <span
                    className={clsx(
                      styles.dayNumber,
                      isCurrentDay && styles.dayNumberToday
                    )}
                  >
                    {format(cellDay, 'd')}
                  </span>

                  <button
                    type="button"
                    className={styles.quickAddBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDayClick(cellDay);
                    }}
                    title="Add task on this date"
                    aria-label="Add task"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {/* Day Tasks Container with Auto Alignment and Truncation */}
                <div className={styles.tasksList}>
                  {dayTasks.map((task) => {
                    const isOverdue = isTaskOverdue(task);
                    return (
                      <div
                        key={task._id}
                        onClick={(e) => {
                          e.stopPropagation();
                          dispatch(openTaskDrawer(task._id));
                        }}
                        className={clsx(
                          styles.taskChip,
                          getPriorityClass(task.priority, task.status),
                          isOverdue && styles.taskChipOverdue
                        )}
                        title={`${task.title} (${task.status || 'todo'} - ${task.priority || 'medium'})${isOverdue ? ' - OVERDUE' : ''}`}
                      >
                        {isOverdue ? (
                          <AlertTriangle size={10} style={{ color: 'var(--cw-danger)', flexShrink: 0 }} />
                        ) : (
                          <span
                            className={styles.taskDot}
                            style={{ backgroundColor: getStatusDotColor(task.status) }}
                          />
                        )}
                        <span className={styles.taskTitle}>{task.title}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CalendarPage;
