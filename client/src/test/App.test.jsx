import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import store from '../app/store';
import Button from '../components/ui/Button/Button';
import Badge from '../components/ui/Badge/Badge';
import Input from '../components/ui/Input/Input';
import LoginPage from '../pages/public/Auth/LoginPage';
import RegisterPage from '../pages/public/Auth/RegisterPage';
import OnboardingPage from '../pages/public/Onboarding/OnboardingPage';
import NotFoundPage from '../pages/public/NotFound/NotFoundPage';
import Footer from '../components/navigation/Footer/Footer';

describe('CrewWeave Frontend Component & Form Tests', () => {
  it('renders Button with variants and handles click events', () => {
    let clicked = false;
    render(
      <Button variant="primary" onClick={() => { clicked = true; }}>
        Click Test
      </Button>
    );

    const btn = screen.getByRole('button', { name: /Click Test/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(clicked).toBe(true);
  });

  it('renders Badge with correct status style', () => {
    render(<Badge variant="in_progress">In Progress</Badge>);
    const badge = screen.getByText('In Progress');
    expect(badge).toBeInTheDocument();
  });

  it('renders Input with label and error state', () => {
    render(<Input label="Task Title" error="Title is required" />);
    expect(screen.getByText('Task Title')).toBeInTheDocument();
    expect(screen.getByText('Title is required')).toBeInTheDocument();
  });

  it('renders LoginPage with form inputs and demo fast fill buttons', () => {
    render(
      <Provider store={store}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByRole('heading', { name: /Welcome back/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Alex/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sarah/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Jordan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Marcus/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Elena/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /David/i })).toBeInTheDocument();
  });

  it('renders RegisterPage and validates password confirmation', () => {
    render(
      <Provider store={store}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByRole('heading', { name: /Create your account/i })).toBeInTheDocument();
    const nameInput = screen.getByLabelText(/Full Name/i);
    const emailInput = screen.getByLabelText(/Work Email/i);
    const submitBtn = screen.getByRole('button', { name: /Create Account/i });

    fireEvent.change(nameInput, { target: { value: 'New Developer' } });
    fireEvent.change(emailInput, { target: { value: 'dev@crewweave.io' } });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Password must be at least 6 characters/i)).toBeInTheDocument();
  });

  it('renders OnboardingPage across workspace and project setup steps without ReferenceError', () => {
    render(
      <Provider store={store}>
        <MemoryRouter>
          <OnboardingPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByRole('heading', { name: /Tell us about yourself/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Skip/i }));

    expect(screen.getByRole('heading', { name: /Name your workspace/i })).toBeInTheDocument();
    const wsNameInput = screen.getByLabelText(/Workspace Name/i);
    expect(wsNameInput).toBeInTheDocument();
    fireEvent.change(wsNameInput, { target: { value: 'My Engineering Team' } });
    expect(wsNameInput).toHaveValue('My Engineering Team');
  });

  it('renders NotFoundPage with 404 message and back link', () => {
    render(
      <Provider store={store}>
        <MemoryRouter>
          <NotFoundPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Page Not Found/i })).toBeInTheDocument();
  });

  it('renders custom portfolio Footer with creator links and tech stack badges', () => {
    render(
      <Provider store={store}>
        <Footer />
      </Provider>
    );

    expect(screen.getByText(/CrewWeave/i)).toBeInTheDocument();
    expect(screen.getByText(/Built & Designed by/i)).toBeInTheDocument();
    expect(screen.getByText('Sangeet')).toBeInTheDocument();

    // Verify tech stack
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('Node.js')).toBeInTheDocument();
    expect(screen.getByText('Express')).toBeInTheDocument();
    expect(screen.getByText('MongoDB')).toBeInTheDocument();
    expect(screen.getByText('Socket.IO')).toBeInTheDocument();

    // Verify GitHub and LinkedIn portfolio links
    const githubLink = screen.getByRole('link', { name: /Sangeet GitHub Profile/i });
    expect(githubLink).toHaveAttribute('href', 'https://github.com/Sangeet-30');
    expect(githubLink).toHaveAttribute('target', '_blank');

    const linkedinLink = screen.getByRole('link', { name: /Sangeet LinkedIn Profile/i });
    expect(linkedinLink).toHaveAttribute('href', 'https://www.linkedin.com/in/sangeet-a62094255/');
    expect(linkedinLink).toHaveAttribute('target', '_blank');
  });

  describe('Authentication, Theme & Workspace Redux State', () => {
    it('manages cookie-based auth credentials and session logout cleanly', async () => {
      const { setCredentials, logoutUser } = await import('../features/auth/authSlice');
      
      store.dispatch(setCredentials({
        user: { _id: 'u123', name: 'Security Tester', email: 'sec@crewweave.io' },
        defaultWorkspaceId: 'ws123',
      }));

      let state = store.getState().auth;
      expect(state.isAuthenticated).toBe(true);
      expect(state.user.name).toBe('Security Tester');
      expect(state.currentWorkspaceId).toBe('ws123');

      // Logout clears user and authentication without touching non-existent token
      store.dispatch(logoutUser());
      state = store.getState().auth;
      expect(state.isAuthenticated).toBe(false);
      expect(state.user).toBeNull();
      expect(state.currentWorkspaceId).toBeNull();
    });

    it('toggles dark and light themes smoothly', async () => {
      const { setTheme, toggleTheme } = await import('../features/theme/themeSlice');

      store.dispatch(setTheme('dark'));
      expect(store.getState().theme.mode).toBe('dark');

      store.dispatch(toggleTheme());
      expect(store.getState().theme.mode).toBe('light');
    });

    it('switches current active workspace correctly', async () => {
      const { setCurrentWorkspace, setWorkspaces } = await import('../features/auth/authSlice');

      store.dispatch(setWorkspaces([
        { _id: 'ws_alpha', name: 'Alpha Workspace' },
        { _id: 'ws_beta', name: 'Beta Workspace' },
      ]));

      store.dispatch(setCurrentWorkspace('ws_beta'));
      expect(store.getState().auth.currentWorkspaceId).toBe('ws_beta');
    });
  });
});
