const express = require('express');
const fs = require('fs').promises;
const path = require('path');

const router = express.Router();

// File path for storing repeatable expenses
const REPEATABLE_EXPENSES_FILE = path.join(__dirname, 'data', 'repeatable-expenses.json');

// Ensure data directory exists
async function ensureDataDirectory() {
  const dataDir = path.dirname(REPEATABLE_EXPENSES_FILE);
  try {
    await fs.access(dataDir);
  } catch {
    await fs.mkdir(dataDir, { recursive: true });
  }
}

// Load repeatable expenses from file
async function loadRepeatableExpenses() {
  try {
    await ensureDataDirectory();
    const data = await fs.readFile(REPEATABLE_EXPENSES_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    // If file doesn't exist or is empty, return empty array
    return [];
  }
}

// Save repeatable expenses to file
async function saveRepeatableExpenses(expenses) {
  try {
    await ensureDataDirectory();
    await fs.writeFile(REPEATABLE_EXPENSES_FILE, JSON.stringify(expenses, null, 2));
    return true;
  } catch (error) {
    console.error('Error saving repeatable expenses:', error);
    return false;
  }
}

// Generate unique ID for new expenses
function generateId() {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}


// GET /api/repeatable-expenses - Get all repeatable expenses
router.get('/', async (req, res) => {
  try {
    const expenses = await loadRepeatableExpenses();
    console.log(`📋 Loaded ${expenses.length} repeatable expenses`);
    res.json(expenses);
  } catch (error) {
    console.error('Error loading repeatable expenses:', error);
    res.status(500).json({ error: 'Failed to load repeatable expenses' });
  }
});

// POST /api/repeatable-expenses - Create new repeatable expense
router.post('/', async (req, res) => {
  try {
    const { name, amount, dayOfMonth, category, isActive } = req.body;

    // Validation
    if (!name || !amount || !dayOfMonth) {
      return res.status(400).json({ error: 'Name, amount, and dayOfMonth are required' });
    }

    if (typeof amount !== 'number' || amount <= 0) {
      return res.status(400).json({ error: 'Amount must be a positive number' });
    }

    if (typeof dayOfMonth !== 'number' || dayOfMonth < 1 || dayOfMonth > 31) {
      return res.status(400).json({ error: 'DayOfMonth must be between 1 and 31' });
    }

    const expenses = await loadRepeatableExpenses();
    
    const newExpense = {
      id: generateId(),
      name: name.trim(),
      amount: parseFloat(amount),
      dayOfMonth: parseInt(dayOfMonth),
      category: category || 'Egyéb',
      categoryId: req.body.categoryId || null,
      categoryIcon: req.body.categoryIcon || 'pricetag-outline',
      categoryColor: req.body.categoryColor || '#64748b',
      isActive: isActive !== false, // Default to true if not specified
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    expenses.push(newExpense);
    
    const saved = await saveRepeatableExpenses(expenses);
    if (!saved) {
      return res.status(500).json({ error: 'Failed to save repeatable expense' });
    }

    console.log(`✅ Created new repeatable expense: ${newExpense.name} - ${newExpense.amount} Ft on day ${newExpense.dayOfMonth}`);
    res.status(201).json(newExpense);
  } catch (error) {
    console.error('Error creating repeatable expense:', error);
    res.status(500).json({ error: 'Failed to create repeatable expense' });
  }
});

// PATCH /api/repeatable-expenses/:id/toggle - Toggle active status

// PATCH /api/repeatable-expenses/:id/toggle - Toggle active status
router.patch('/:id/toggle', async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    const expenses = await loadRepeatableExpenses();
    const expenseIndex = expenses.findIndex(expense => expense.id === id);

    if (expenseIndex === -1) {
      return res.status(404).json({ error: 'Repeatable expense not found' });
    }

    expenses[expenseIndex].isActive = isActive;
    expenses[expenseIndex].updatedAt = new Date().toISOString();

    const saved = await saveRepeatableExpenses(expenses);
    if (!saved) {
      return res.status(500).json({ error: 'Failed to update repeatable expense' });
    }

    console.log(`🔄 Toggled repeatable expense ${expenses[expenseIndex].name} to ${isActive ? 'active' : 'inactive'}`);
    res.json(expenses[expenseIndex]);
  } catch (error) {
    console.error('Error toggling repeatable expense:', error);
    res.status(500).json({ error: 'Failed to toggle repeatable expense' });
  }
});

// DELETE /api/repeatable-expenses/:id - Delete repeatable expense
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const expenses = await loadRepeatableExpenses();
    const expenseIndex = expenses.findIndex(expense => expense.id === id);

    if (expenseIndex === -1) {
      return res.status(404).json({ error: 'Repeatable expense not found' });
    }

    const deletedExpense = expenses.splice(expenseIndex, 1)[0];

    const saved = await saveRepeatableExpenses(expenses);
    if (!saved) {
      return res.status(500).json({ error: 'Failed to delete repeatable expense' });
    }

    console.log(`🗑️ Deleted repeatable expense: ${deletedExpense.name}`);
    res.json({ message: 'Repeatable expense deleted successfully', expense: deletedExpense });
  } catch (error) {
    console.error('Error deleting repeatable expense:', error);
    res.status(500).json({ error: 'Failed to delete repeatable expense' });
  }
});

// PUT /api/repeatable-expenses/:id - Update repeatable expense
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, amount, dayOfMonth, category, isActive } = req.body;

    // Validation
    if (!name || !amount || !dayOfMonth) {
      return res.status(400).json({ error: 'Name, amount, and dayOfMonth are required' });
    }

    if (typeof amount !== 'number' || amount <= 0) {
      return res.status(400).json({ error: 'Amount must be a positive number' });
    }

    if (typeof dayOfMonth !== 'number' || dayOfMonth < 1 || dayOfMonth > 31) {
      return res.status(400).json({ error: 'DayOfMonth must be between 1 and 31' });
    }

    const expenses = await loadRepeatableExpenses();
    const expenseIndex = expenses.findIndex(expense => expense.id === id);

    if (expenseIndex === -1) {
      return res.status(404).json({ error: 'Repeatable expense not found' });
    }

    expenses[expenseIndex] = {
      ...expenses[expenseIndex],
      name: name.trim(),
      amount: parseFloat(amount),
      dayOfMonth: parseInt(dayOfMonth),
      category: category || 'Egyéb',
      categoryId: req.body.categoryId || expenses[expenseIndex].categoryId,
      categoryIcon: req.body.categoryIcon || expenses[expenseIndex].categoryIcon,
      categoryColor: req.body.categoryColor || expenses[expenseIndex].categoryColor,
      isActive: isActive !== false,
      updatedAt: new Date().toISOString()
    };

    const saved = await saveRepeatableExpenses(expenses);
    if (!saved) {
      return res.status(500).json({ error: 'Failed to update repeatable expense' });
    }

    console.log(`📝 Updated repeatable expense: ${expenses[expenseIndex].name}`);
    res.json(expenses[expenseIndex]);
  } catch (error) {
    console.error('Error updating repeatable expense:', error);
    res.status(500).json({ error: 'Failed to update repeatable expense' });
  }
});

// POST /api/repeatable-expenses/process - Process monthly repeatable expenses
// This endpoint should be called periodically (e.g., daily) to check if any repeatable expenses should be added
router.post('/process', async (req, res) => {
  try {
    const { targetDate, mode = 'current' } = req.body; // mode: 'current' or 'upcoming'
    const processDate = targetDate ? new Date(targetDate) : new Date();
    const today = processDate.getDate();
    const currentMonth = processDate.getMonth();
    const currentYear = processDate.getFullYear();
    
    const expenses = await loadRepeatableExpenses();
    
    let activeExpenses;
    if (mode === 'upcoming') {
      // Get all upcoming expenses for the next 12 months
      activeExpenses = expenses.filter(expense => expense.isActive);
    } else {
      // Original logic: only process today's expenses
      activeExpenses = expenses.filter(expense => expense.isActive && expense.dayOfMonth === today);
    }
    
    if (activeExpenses.length === 0) {
      return res.json({ message: 'No repeatable expenses to process', processedCount: 0 });
    }

    // Generate upcoming occurrences for next 12 months
    const processedExpenses = [];
    
    for (const expense of activeExpenses) {
      if (mode === 'upcoming') {
        // Generate next 12 months of occurrences
        for (let monthOffset = 0; monthOffset < 12; monthOffset++) {
          const targetMonth = (currentMonth + monthOffset) % 12;
          const targetYear = currentYear + Math.floor((currentMonth + monthOffset) / 12);
          
          // Check if this occurrence is in the future (including current month if day hasn't passed)
          const targetOccurrence = new Date(targetYear, targetMonth, expense.dayOfMonth);
          const now = new Date();
          
          if (targetOccurrence >= now || 
              (targetOccurrence.getMonth() === now.getMonth() && 
               targetOccurrence.getFullYear() === now.getFullYear() && 
               expense.dayOfMonth >= now.getDate())) {
            
            processedExpenses.push({
              ...expense,
              processedAt: new Date().toISOString(),
              targetDate: targetOccurrence.toISOString().split('T')[0],
              scheduledFor: `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(expense.dayOfMonth).padStart(2, '0')}`
            });
          }
        }
      } else {
        // Original logic: process today's expenses
        processedExpenses.push({
          ...expense,
          processedAt: new Date().toISOString(),
          targetDate: processDate.toISOString().split('T')[0]
        });
      }
    }

    console.log(`🔄 Processed ${processedExpenses.length} repeatable expenses (mode: ${mode}) for ${processDate.toDateString()}`);
    res.json({ 
      message: `Processed ${processedExpenses.length} repeatable expenses`, 
      processedCount: processedExpenses.length,
      expenses: processedExpenses,
      mode: mode
    });
  } catch (error) {
    console.error('Error processing repeatable expenses:', error);
    res.status(500).json({ error: 'Failed to process repeatable expenses' });
  }
});

// GET /api/repeatable-expenses/upcoming - Get upcoming repeatable expenses for the next 30 days
router.get('/upcoming', async (req, res) => {
  try {
    const expenses = await loadRepeatableExpenses();
    const activeExpenses = expenses.filter(expense => expense.isActive);
    
    const today = new Date();
    const currentDay = today.getDate();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    
    const upcoming = [];
    
    // Check next 30 days
    for (let i = 0; i < 30; i++) {
      const checkDate = new Date(today);
      checkDate.setDate(today.getDate() + i);
      
      const dayOfMonth = checkDate.getDate();
      const matchingExpenses = activeExpenses.filter(expense => expense.dayOfMonth === dayOfMonth);
      
      if (matchingExpenses.length > 0) {
        upcoming.push({
          date: checkDate.toISOString().split('T')[0],
          dayOfMonth,
          expenses: matchingExpenses
        });
      }
    }
    
    console.log(`📅 Found ${upcoming.length} days with upcoming repeatable expenses`);
    res.json(upcoming);
  } catch (error) {
    console.error('Error getting upcoming repeatable expenses:', error);
    res.status(500).json({ error: 'Failed to get upcoming repeatable expenses' });
  }
});

module.exports = router;