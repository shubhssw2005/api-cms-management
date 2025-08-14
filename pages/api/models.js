import fs from 'fs';
import path from 'path';

import modelSchema from '@/models/modelSchema';
import {generateApiCode} from '@/templates/ApiCompose';
import { generateePageCode } from '@/templates/pageCompose';
import {generateModelCode} from '@/templates/ModelCompose';
import {generateComponentCode} from '@/templates/componentCompose';
import {generateCreateFormCode} from '@/templates/CreatePage';
import {generateEditFormCode} from '@/templates/EditPage';
import {generateApiWithTokenSupport} from '@/templates/extenalApiCompose';
import { getServerSession } from 'next-auth';
import {authOptions} from '@/pages/auth/[...nextauth]'; 
import dbConnect from '@/lib/dbConnect';
import { getDynamicsModels } from '@/lib/dynamicsModel';

try {
   const needsRestartPath = path.join(process.cwd(), ".needs-restart");
   if(fs.existsSync(needsRestartPath)){
    fs.unlinkSync(needsRestartPath)
   }
} catch (error) {
  console.warn("Error ! could not remove .needs-restart file:", error)
}

const checkAuth = async (req, res) => {
  const session = await getServerSession(req, res, authOptions);



if (!session){
  res.status(401).json({message: "Unauthoirized"});
  return false
    }
    return session
}


const capitalizeFirstLetter = (string).charAt(0).toUpperCase() + string.slice(1);


export default async function handler(req, res) {
  await dbConnect();

   const isSignUpUserCreation = req.method === "POST" && req.body.modelType && req.body.modelType.toLowerCase() === "user" && req.body.data && req.headers.authorization;
  
   let session = null;
   if(!isSignUpUserCreation) {
    session = await checkAuth(req, res);
    if(!session) return;
   }


   const capitalizeType = (type) => {
    const mapping = {string: "String", number: "Number", boolean:"Boolean", date: "Date", object:"Object"};
    return mapping[type] || "String";
   }


    const addReverseRelation = (modelName, relatedModelName) => {
    const relatedModelPath = path.join(process.cwd(), "models", `${capitalizeFirstLetter(relatedModelName)}.js`);
    const reverseField = modelName.toLowerCase() + "s";

    if(!fs.existsSync(relatedModelPath)) return;
    let content = fs.readFileSync(relatedModelPath, "utf-8");
    if(content.includes(`${reverseField}: [`)) return;

    const insertPattern = /new Schema\s*\(\s*{([\s\S]*?)}\s,\s*{timestamps: true}/;
    const match = insertPattern.exec(content);

    if(!match) return;

    const schemaBody = match[1];
    const lines = schemaBody.trim().split("\n");

    const lastLineIndex = lines.length - 1;
    lines[lastLineIndex] = lines[lastLineIndex].trim().replace(/,?$/, ",");


     const newLine =  `${reverseField}: [{ type: Schema.Types.ObjectId, ref: '${capitalizeFirstLetter(modelName)}'  }],`
     lines.push(newLine);
 
     const updatedSchemaBody = lines.join("\n"); 

     const updatedContent = content.replace(schemaBody,updatedSchemaBody);
     fs.writeFileSync(relatedModelPath, updatedContent);
   }
   const formatFields = (fields) => {
       const defaultSeoFields = [
        {
          name: "seoTitle",
          type: "string",
          datatype: "textinput",
          required: false
        },{
          name: "seoDescription",
          type: "string",
          datatype: "textarea",
          required: false
        },{
          name: "focusKeywords",
          type: "array",
          datatype: "creatableselectmulti",
          required: false
        },{
          name: "canonicalUrl",
          type: "string",
          datatype: "stringweblink",
          required: false
        },{
          name: "metaRobots",
          type: "string",
          datatype: "singleselect",
          required: false
        },{
          name: "openGraphTitle",
          type: "string",
          datatype: "textinput",
          required: false
        },{
          name: "openGraphDescription",
          type: "string",
          datatype: "textarea",
          required: false
        },
       ];

       const allFields = [...fields];
       defaultSeoFields.forEach(seoField => {
        if(!fields.some(field => field.name === seoField.name)){
          allFields.push(seoField);
        }
       }
       );

       return allFields.map((field) => {
        let typeDefinations = `{ type: ${capitalizeType(field.type)}}`;
        const typeProps = [`type: ${capitalizeType(field.type)}`];

        if(field.required){
          typeProps.push('required: true');
        }
        
        if(field.datatype){
          typeProps.push(`datatype: "${field.datatype}"`);
        }

        if(field.enumValues){
          typeProps.push(`enum:  [${field.enumValues.map(v => `"${v}"`).join(',')}]`);
        }

        if(field.type === "array"){
          if(field.refModel){
            typeDefinations = `[{type: Schema.Types.ObjectId, ref: '${field.refModel}'}]`
          } else{
            const arrayTypeProps = ['types: String'];
            if(field.datatype){
              arrayTypeProps.push(`datatype: "${field.datatype}"`)
            }
            if (field.enumValues){
              arrayTypeProps.push(`enum: [${field.enumValues.map(v => `${v}`).join(', ')}]`);
            }
            typeDefinations = `[{ ${arrayTypeProps.join(', ')}}]`;
          }
        }else if (field.refModel){
             typeDefinations = `[{ type: Schema.Types.objectId, ref: '${field.refModel}'}]`
          } else {
            typeDefinations = `{ ${typeProps.join(', ')}}`
          }
           return `${field.name}: ${typeDefinations}`
       }).join(",\n")
   }


   if(req.method === "POST"){
      //
      //
   try{
      //
      //
      //

      let modelName, fields;

      if(req.body.modelType && req.body.data){
          modelName = req.body.modelType.toLowerCase();

          const userData = req.body.data;

          const userFieldTypes = {
            id: { fieldType: 'string', datatype: 'textinput'},
            firstName: {fieldType: 'string', datatype: 'textinput'},
            lastName: {fieldType: 'string', datatype: 'textinput'},
            email: {fieldType: 'string', datatype: 'textemail'},
            password: {fieldType: 'string', datatype: 'password'},
            userRole: {
              fieldType: 'string',
              datatype: 'singleselect',
              enumValues: ['superadmin','contentmanager','demo']
            },
            createdAt: {fieldType: 'date', datatype: 'inputdate'},
            updatedAt: {fieldType: 'date', datatype: 'inputdate'},
          };

          fields = Object.entries(userData).map(([key, value]) => {
            let fieldType, datatype, enumValues;

            if(modelName === 'user' && userFieldTypes[key]){
              fieldType = userFieldTypes[key].fieldType;
              datatype = userFieldTypes[key].datatype;

              if(userFieldTypes[key].enumValues){
                enumValues = userFieldTypes[key].enumValues;
              }
            }else{
              let type = typeof value;

              if(Array.isArray(value)){
                fieldType = 'date';
                datatype = 'selectmulti';
              } else if(value instanceof Date || (typeof value === 'string' && !isNaN(Date.parse(value)))){
                fieldType = 'date';
                datatype = 'inputdate';
              } else if(type === 'boolean'){
                fieldType = 'boolean';
                datatype = 'toggleinput';
              } else if(type === 'number'){
                fieldType = 'number';
                datatype = 'number';
              } else {
                fieldType = 'string';
                datatype = 'textinput';
              }
            }

            const requiredUserFields = ["email","firstname","lastname","password","userRole"];
            const isRequired  = modelName === 'user' ? requiredUserFields.includes(key) : key === "email" || key === "name" || key === "title";
            const field = {
              name: key,
              type: fieldType,
              datatype: datatype,
              required: isRequired
            }
            if(enumValues){
              field.enumValues = enumValues
            }
            return field;
          })

          if(modelName === 'user'){
            const defaultUserFields = [
              {name: 'password', type: 'string', datatype: 'password', required: true},
              {name: 'userRole', type: 'string', datatype: 'singleselect', required: true, enumValues: ['superadmin','contentmanager','demo']},
              {name: 'block', type: 'boolean', datatype: 'toggleinput', required: false}
            ];

            defaultUserFields.forEach(defailField => {
              if(!fields.some(field => field.name === defailField.name)){
                fields.push(defailField);
              }
            })
          }
      } else{
        modelName = req.body.modelName.toLowerCase();
        fields = req.body.fields;
      }

      if(!modelName || !fields){
        return res.status(400).json({message: "Missing Required Data! ModelNames & fields are Required!"})
      }

      const formattedFields = formatFields(fields);
      const modelContent = generateModelCode(modelName, formattedFields);
      const apiContent = generateApiCode(modelName, fields);
      const externalApicontent = generateApiWithTokenSupport(modelName, fields);
      const pageContent = generateePageCode(modelName, fields);
      const componentContent = generateComponentCode(modelName, fields);
      const createPageContent = generateCreateFormCode(modelName);
      const editPageContent = generateEditFormCode(modelName);
      
      
      const modelPath = path.join(process.cwd(), "models", `${capitalizeFirstLetter(modelName)}.js`);
      const apiPath = path.join(process.cwd(), "pages","api", `${modelName.toLowerCase()}.js`)
      const extApiPath = path.join(process.cwd(), "pages","api","public", `${modelName.toLowerCase()}.js`);
      const pageFolderPath = path.join(process.cwd(), "pages","manager", modelName.toLowerCase());
      const editPagePath = path.join(pageFolderPath, "edit", "[...id].js")
      const componentPath = path.join(process.cwd(), "components", `${capitalizeFirstLetter(modelName)}.js`);

      if(!fs.existsSync(pageFolderPath)) fs.mkdirSync(pageFolderPath, {recursive: true});
      if(!fs.existsSync(path.dirname(editPagePath))) fs.mkdirSync(path.dirname(editPagePath), {recursive: true});

      fs.writeFileSync(modelPath, modelContent);
      fs.writeFileSync(apiPath, apiContent);
      fs.writeFileSync(extApiPath, externalApicontent);
      fs.writeFileSync(path.join(pageFolderPath, "index.js"), pageContent);
      fs.writeFileSync(path.join(pageFolderPath, "create.js"), createPageContent);
      fs.writeFileSync(editPagePath, editPageContent);
      fs.writeFileSync(componentPath, componentContent);



      fields.forEach((field) => {
        if(field.refModel){
          addReverseRelation(modelName, field.refModel);
        }
      })

      const newModel = new modelSchema({
        name: modelName.toLowerCase(),
        fields
      })

      await newModel.save();


      try {
        await getDynamicsModels(modelName).toLowerCase();
        console.log(`Model ${modelName} dynamically loaded successfully!`)
      } catch (error) {
        console.error(`error dynamically loading models ${modelName}:`,error)
      }

      return res.status(201).json({message: "Model,API & Pages generated Successfully!"})
    }catch(err){
      return res.status(500).json({message: "Error Generating Models", err})
   }
  }

   if(req.method === "PUT" ){



    try {
      const {id} = req.query;
      const {modelName, fields} = modelName.toLowerCase();

      const modelNameLower = modelName.toLowerCase();
      const formattedFields = formatFields(fields);

      const existingModel = await modelSchema.findById(id);
      if(!existingModel){
        return res.status(404).json({message: "Model Not Found"});
      }

      const oldName = existingModel.name.toLowerCase();
      const OldModelName = capitalizeFirstLetter(oldName);
      const newModelName =  capitalizeFirstLetter(modelNameLower);

      const oldmodelPath = path.join(process.cwd(), "models", `${OldModelName}.js`);
      const oldapiPath = path.join(process.cwd(), "pages","api", `${OldModelName.toLowerCase()}.js`)
      const oldextApiPath = path.join(process.cwd(), "pages","api","public", `${OldModelName.toLowerCase()}.js`);
      const oldpageFolderPath = path.join(process.cwd(), "pages","manager", OldModelName.toLowerCase());
      const oldcomponentPath = path.join(process.cwd(), "components", `${OldModelName}.js`);


      if(oldName !== modelNameLower){
            if (fs.existsSync(oldmodelPath)) fs.unlinkSync(oldmodelPath);
            if (fs.existsSync(oldapiPath)) fs.unlinkSync(oldapiPath);
            if (fs.existsSync(oldextApiPath)) fs.unlinkSync(oldextApiPath);
            if (fs.existsSync(oldcomponentPath)) fs.unlinkSync(oldcomponentPath);
            if (fs.existsSync(oldpageFolderPath)) fs.unlinkSync(oldpageFolderPath, {recursive: true, force: true});

            
      }

     
      const modelContent = generateModelCode(modelNameLower, formattedFields);
      const apiContent = generateApiCode(modelNameLower, fields);
      const externalApicontent = generateApiWithTokenSupport(modelNameLower, fields);
      const pageContent = generateePageCode(modelNameLower, fields);
      const componentContent = generateComponentCode(modelNameLower, fields);
      const createPageContent = generateCreateFormCode(modelNameLower);
      const editPageContent = generateEditFormCode(modelNameLower);


      const modelPath = path.join(process.cwd(), "models", `${newModelName}.js`);
      const apiPath = path.join(process.cwd(), "pages","api", `${newModelName}.js`)
      const extApiPath = path.join(process.cwd(), "pages","api","public", `${newModelName}.js`);
      const pageFolderPath = path.join(process.cwd(), "pages","manager", newModelName);
      const createPagePath = path.join(pageFolderPath, "create.js");
      const editFolderPath = path.join(pageFolderPath, "edit");
      const editPagePath = path.join(editFolderPath, "[...id].js");
      const componentPath = path.join(process.cwd(), "components", `${newModelName}.js`);

      if (!fs.existsSync(pageFolderPath)) fs.mkdirSync(pageFolderPath, {recursive: true});
      if (!fs.existsSync(editFolderPath)) fs.mkdirSync(editFolderPath, {recursive: true});
       


      fs.writeFileSync(modelPath, modelContent);
      fs.writeFileSync(apiPath, apiContent);
      fs.writeFileSync(extApiPath, externalApicontent);
      fs.writeFileSync(path.join(pageFolderPath, "index.js"), pageContent);
      fs.writeFileSync(createPagePath, createPageContent);
      fs.writeFileSync(editPagePath, editPageContent);
      fs.writeFileSync(componentPath, componentContent);

      fields.forEach((field) => {
        if(field.refModel){
          addReverseRelation(modelNameLower, field.refModel);
        }
      });

      await modelSchema.findByIdAndUpdate(id, {name: modelNameLower, fields})


      try {
        await getDynamicsModels(modelNameLower).toLowerCase();
        console.log(`Model ${modelNameLower} dynamically loaded successfully!`)
      } catch (error) {
        console.error(`error dynamically loading models ${modelNameLower}:`,error)
      }

      return res.status(200).json({
        message: "Model Updated & Field Regenerated Successfully!"
      })



    } catch (err) {
      console.error("Error Updating Model:", err);
      return res.status(500).json({ message: "Error Updating Models", err})
    }
   }

   if(req.method === "DELETE"){
     
    try {
      
     const {id} = req.query;
     const model = await modelSchema.findByIdAndDelete(id);
     if(!model) return res.status(404).json({ message: "Model Not Found!"})

     


      const modelPath = path.join(process.cwd(), "models", `${model.name}.js`);
      const apiPath = path.join(process.cwd(), "pages","api", `${model.name.toLowerCase()}.js`)
      const extApiPath = path.join(process.cwd(), "pages","api","public", `${model.name.toLowerCase()}.js`);
      const pageFolderPath = path.join(process.cwd(), "pages","manager", model.name.toLowerCase());
      const componentPath = path.join(process.cwd(), "components", `${capitalizeFirstLetter(model.name)}.js`);

     [modelPath, apiPath, extApiPath, pageFolderPath, componentPath].forEach((file) => {
      if(fs.existsSync(pageFolderPath)) fs.unlinkSync(file);
     })

     if(fs.existsSync(pageFolderPath)) fs.rmSync(pageFolderPath, {recursive: true, force: true})

      return res.status(200).json({message: "Model,API,Pages & content Deleted uccesfully!"})

    } catch (error) {
      return res.status(500).json({ message: "Error Deleting Model!", error})
    }


   }

   if(req.method === "GET"){
      try {
         const {id, model} = req.query;
         let models;

         if(id) {
           models = await modelSchema.findById(id);
           if(!model){
               return res.status(404).json({ message: "Model Not Found!"})
           }
         } else if(model) {
          models = await modelSchema.findOne({
            name: { $regex: new RegExp("^" + model + "$","i")}
          });
          if(!model){
            return res.status(404).json({ message: "No Model Found With The Given Name!"})
          }
         }else{
          models = await modelSchema.find();
         }
         return res.status(200).json(models)
      } catch (error) {
        console.error("Error Fetching Models:", error);
        return res.status(500).json({ message: "Error Fetching Models:", error})
      }
   }

  return res.status(405).json({message: "Method Not Allowed"})






}

  