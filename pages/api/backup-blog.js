import mongoose from 'mongoose';
import dbConnect from '../../lib/dbConnect.js';
import { requireApprovedUser } from '../../middleware/auth.js';
import MinIOBackupService from '../../services/MinIOBackupService.js';
import Post from '../../models/Post.js';
import Media from '../../models/Media.js';
import Outbox from '../../models/Outbox.js';

/**
 * Blog Backup API
 * Creates zip backup of user's blog data and stores in S3
 */
export default async function handler(req, res) {
    try {
        await dbConnect();

        const user = await requireApprovedUser(req, res);
        if (!user) return;

        switch (req.method) {
            case 'POST':
                return await createBackup(req, res, user);
            case 'GET':
                return await listBackups(req, res, user);
            default:
                return res.status(405).json({
                    success: false,
                    message: `Method ${req.method} not allowed`
                });
        }
    } catch (error) {
        console.error('Backup API error:', error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
}

async function createBackup(req, res, user) {
    const session = await mongoose.startSession();
    
    try {
        session.startTransaction();
        
        console.log(`🚀 Starting backup for user: ${user.email}`);
        
        // Create backup using MinIO service
        const backupService = new MinIOBackupService();
        const backupResult = await backupService.backupUserBlogData(user._id, user.email);
        
        // Log backup event
        await Outbox.create([{
            aggregate: 'User',
            aggregateId: user._id,
            eventType: 'BlogBackupCreated',
            payload: {
                userId: user._id,
                userEmail: user.email,
                backupKey: backupResult.s3Key,
                backupSize: backupResult.size,
                postsCount: backupResult.metadata.postsCount,
                mediaCount: backupResult.metadata.mediaCount,
                timestamp: new Date()
            },
            version: 1,
            idempotencyKey: `${user._id}-${Date.now()}-BlogBackupCreated`
        }], { session });
        
        await session.commitTransaction();
        
        res.status(201).json({
            success: true,
            message: 'Blog backup created successfully',
            data: {
                backupId: backupResult.objectName || backupResult.s3Key,
                downloadUrl: backupResult.downloadUrl,
                size: backupResult.metadata.totalSize,
                postsIncluded: backupResult.metadata.postsCount,
                mediaFilesIncluded: backupResult.metadata.mediaCount,
                bucket: backupResult.bucket,
                etag: backupResult.etag,
                createdAt: new Date().toISOString(),
                expiresAt: new Date(Date.now() + 3600000).toISOString(), // 1 hour
                storageType: 'MinIO'
            }
        });
        
    } catch (error) {
        await session.abortTransaction();
        console.error('Backup creation failed:', error);
        
        res.status(500).json({
            success: false,
            message: 'Failed to create backup',
            error: error.message
        });
    } finally {
        session.endSession();
    }
}

async function listBackups(req, res, user) {
    try {
        const backupService = new S3BackupService();
        const backupsResult = await backupService.listUserBackups(user._id);
        
        res.status(200).json({
            success: true,
            data: {
                backups: backupsResult.backups,
                totalBackups: backupsResult.count || 0,
                user: {
                    id: user._id,
                    email: user.email
                }
            }
        });
        
    } catch (error) {
        console.error('List backups failed:', error);
        
        res.status(500).json({
            success: false,
            message: 'Failed to list backups',
            error: error.message
        });
    }
}