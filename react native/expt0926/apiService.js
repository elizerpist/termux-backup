const API_BASE_URL = 'http://localhost:3001';

class ApiService {
  // Generic API call method
  static async apiCall(endpoint, options = {}) {
    try {
      const url = `${API_BASE_URL}${endpoint}`;
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(`API call failed for ${endpoint}:`, error);
      throw error;
    }
  }

  // Transaction endpoints
  static async getAllTransactions() {
    return await this.apiCall('/transactions');
  }

  static async addTransaction(transactionData) {
    return await this.apiCall('/transactions', {
      method: 'POST',
      body: JSON.stringify(transactionData),
    });
  }

  static async updateTransaction(id, transactionData) {
    return await this.apiCall(`/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(transactionData),
    });
  }

  static async deleteTransaction(id) {
    return await this.apiCall(`/transactions/${id}`, {
      method: 'DELETE',
    });
  }

  // Category endpoints
  static async getAllCategories() {
    return await this.apiCall('/transaction-categories');
  }

  static async getCategoriesByType(type) {
    return await this.apiCall(`/transaction-categories/${type}`);
  }

  static async addCategory(categoryData) {
    return await this.apiCall('/transaction-categories', {
      method: 'POST',
      body: JSON.stringify(categoryData),
    });
  }

  static async updateCategory(id, categoryData) {
    return await this.apiCall(`/transaction-categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(categoryData),
    });
  }

  static async deleteCategory(id) {
    return await this.apiCall(`/transaction-categories/${id}`, {
      method: 'DELETE',
    });
  }

  // Statistics endpoints
  static async getStatistics() {
    return await this.apiCall('/stats');
  }

  static async getCategoryStatistics() {
    return await this.apiCall('/stats/categories');
  }

  static async getMonthlyStatistics() {
    return await this.apiCall('/stats/monthly');
  }

  // Menu state endpoints
  static async getMenuState() {
    return await this.apiCall('/menu-state');
  }

  static async updateMenuState(menuData) {
    return await this.apiCall('/menu-state', {
      method: 'PUT',
      body: JSON.stringify(menuData),
    });
  }

  static async resetMenuState() {
    return await this.apiCall('/menu-state/reset', {
      method: 'POST',
    });
  }
}

export default ApiService;