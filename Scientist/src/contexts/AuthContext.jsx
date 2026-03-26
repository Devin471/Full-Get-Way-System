import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext();
const ALLOWED_WEBSITE_ROLES = ['scientist', 'admin', 'owner'];

const isAllowedWebsiteRole = (role) => ALLOWED_WEBSITE_ROLES.includes(role);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check if user is logged in and verify token
    const initializeAuth = async () => {
      try {
        const token = authService.getToken();

        // Only hydrate cached user when a token exists; otherwise force fresh login
        const savedUser = localStorage.getItem('scientistUser');
        if (token && savedUser) {
          try {
            setUser(JSON.parse(savedUser));
          } catch (error) {
            console.error('Error parsing saved user:', error);
            authService.clearAuthData();
          }
        } else {
          authService.clearAuthData();
        }

        if (authService.isAuthenticated()) {
          try {
            // Verify token with backend
            const response = await authService.verifyToken();
            if (response.status === 'success') {
              const verifiedUser = response.data.user;
              if (isAllowedWebsiteRole(verifiedUser?.role)) {
                setUser(verifiedUser);
                localStorage.setItem('scientistUser', JSON.stringify(verifiedUser));
              } else {
                authService.clearAuthData();
                setUser(null);
              }
            } else {
              // Token is invalid, clear auth data
              authService.clearAuthData();
              setUser(null);
            }
          } catch (error) {
            console.error('Token verification failed:', error);
            // On verification failure, force re-login to avoid auto-landing on dashboard with stale token
            authService.clearAuthData();
            setUser(null);
          }
        }
      } catch (error) {
        console.error('Auth initialization error:', error);
        authService.clearAuthData();
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (credentials) => {
    try {
      const response = await authService.login(credentials);
      if (response.status === 'success') {
        const userData = response.data.user;
        if (!isAllowedWebsiteRole(userData?.role)) {
          authService.clearAuthData();
          setUser(null);
          return {
            success: false,
            message: 'Only Scientist and Admin accounts can log in on this website.'
          };
        }

        setUser(userData);
        localStorage.setItem('scientistUser', JSON.stringify(userData));
        return { success: true, user: userData };
      } else {
        return { success: false, message: response.message };
      }
    } catch (error) {
      console.error('Login error:', error);
      return { 
        success: false, 
        message: error.message || 'Login failed. Please try again.' 
      };
    }
  };

  const register = async (userData) => {
    try {
      const response = await authService.register(userData);
      return { 
        success: true, 
        message: response.message,
        data: response.data 
      };
    } catch (error) {
      console.error('Registration error:', error);
      return { 
        success: false, 
        message: error.message || 'Registration failed. Please try again.',
        errors: error.errors
      };
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Logout error:', error);
      // Continue with local logout even if API call fails
    } finally {
      setUser(null);
      authService.clearAuthData();
    }
  };

  const getProfile = async () => {
    try {
      const response = await authService.getProfile();
      if (response.status === 'success') {
        setUser(response.data.user);
        localStorage.setItem('scientistUser', JSON.stringify(response.data.user));
        return { success: true, user: response.data.user };
      } else {
        return { success: false, message: response.message };
      }
    } catch (error) {
      console.error('Get profile error:', error);
      return { 
        success: false, 
        message: error.message || 'Failed to fetch profile.' 
      };
    }
  };

  const value = {
    user,
    login,
    register,
    logout,
    getProfile,
    isLoading,
    isAuthenticated: !!user
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
