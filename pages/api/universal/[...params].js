import mongoose from 'mongoose';
import dbConnect from '../../../lib/dbConnect.js';
import { requireApprovedUser } from '../../../middleware/auth.js';
import { createUniversalCRUD } from '../../../middleware/dataManagement.js';
import ModelFactory from '../../../lib/ModelFactory.js';
import { modelsConfig } from '../../../config/models.js';

/**
 * Universal API Route Handler
 * Handles CRUD operations for any model
 * 
 * Routes:
 * GET    /api/universal/{model}           - List documents
 * GET    /api/universal/{model}/{id}      - Get single document
 * POST   /api/universal/{model}           - Create document
 * PUT    /api/universal/{model}/{id}      - Update document
 * DELETE /api/universal/{model}/{id}      - Soft delete document
 * POST   /api/universal/{model}/{id}/restore - Restore document
 * GET    /api/universal/{model}/stats     - Get statistics
 * POST   /api/universal/{model}/bulk-delete - Bulk delete
 */

// Initialize models on first load
let modelsInitialized = false;

const initializeModels = () => {
    if (!modelsInitialized) {
        ModelFactory.createModelsFromConfig(modelsConfig);
        modelsInitialized = true;
    }
};

export default async function handler(req, res) {
    try {
        await dbConnect();
        initializeModels();

        const { params } = req.query;
        const [modelName, id, action] = params || [];

        if (!modelName) {
            return res.status(400).json({
                success: false,
                message: 'Model name is required'
            });
        }

        // Capitalize model name to match Mongoose convention
        const capitalizedModelName = modelName.charAt(0).toUpperCase() + modelName.slice(1);

        // Check if model exists
        try {
            mongoose.model(capitalizedModelName);
        } catch (error) {
            return res.status(404).json({
                success: false,
                message: `Model '${capitalizedModelName}' not found`
            });
        }

        // Get CRUD operations for this model
        const crud = createUniversalCRUD(capitalizedModelName);

        // Authentication check (except for GET requests in development)
        if (req.method !== 'GET' || process.env.NODE_ENV === 'production') {
            const user = await requireApprovedUser(req, res);
            if (!user) return; // Auth middleware handles the response
            req.user = user;
        }

        // Route to appropriate handler
        switch (req.method) {
            case 'GET':
                if (id === 'stats') {
                    return await crud.getStats(req, res);
                } else if (id) {
                    return await crud.getById(req, res);
                } else {
                    return await crud.list(req, res);
                }

            case 'POST':
                if (id && action === 'restore') {
                    return await crud.restore(req, res);
                } else if (id === 'bulk-delete') {
                    return await crud.bulkDelete(req, res);
                } else if (!id) {
                    return await crud.create(req, res);
                } else {
                    return res.status(400).json({
                        success: false,
                        message: 'Invalid POST route'
                    });
                }

            case 'PUT':
                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: 'Document ID is required for updates'
                    });
                }
                return await crud.update(req, res);

            case 'DELETE':
                if (!id) {
                    return res.status(400).json({
                        success: false,
                        message: 'Document ID is required for deletion'
                    });
                }
                return await crud.softDelete(req, res);

            default:
                res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
                return res.status(405).json({
                    success: false,
                    message: `Method ${req.method} not allowed`
                });
        }

    } catch (error) {
        console.error('Universal API error:', error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
}

// API Documentation endpoint
export const getApiDocumentation = () => {
    const models = Object.keys(modelsConfig);

    return {
        title: 'Universal API Documentation',
        description: 'Auto-generated CRUD API for all models',
        models: models.map(model => ({
            name: model,
            endpoints: {
                list: `GET /api/universal/${model.toLowerCase()}`,
                get: `GET /api/universal/${model.toLowerCase()}/{id}`,
                create: `POST /api/universal/${model.toLowerCase()}`,
                update: `PUT /api/universal/${model.toLowerCase()}/{id}`,
                delete: `DELETE /api/universal/${model.toLowerCase()}/{id}`,
                restore: `POST /api/universal/${model.toLowerCase()}/{id}/restore`,
                stats: `GET /api/universal/${model.toLowerCase()}/stats`,
                bulkDelete: `POST /api/universal/${model.toLowerCase()}/bulk-delete`
            },
            schema: modelsConfig[model].schema
        }))
    };
};