const express = require('express');
const router = express.Router();
const { supabase } = require('../config/supabase');

router.get('/db-test', async (req, res) => {
  try {
    const { data, error } = await supabase.from('jobs').select('id').limit(1);
    
    if (error) {
      return res.status(500).json({ success: false, message: 'Database connection failed', error: error.message });
    }

    res.json({ success: true, message: 'Database connection successful', count: data.length });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
});

module.exports = router;
