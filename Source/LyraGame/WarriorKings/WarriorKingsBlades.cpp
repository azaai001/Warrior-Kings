// Builds the ada fighting blade and the eben ceremonial blade from simple shapes.

#include "WarriorKings/WarriorKingsBlades.h"

#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "GameFramework/Actor.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"

UStaticMeshComponent* WarriorKingsBlades::AddPiece(AActor* Owner, USceneComponent* Parent, const TCHAR* MeshPath, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color)
{
	if (Owner == nullptr || Parent == nullptr)
	{
		return nullptr;
	}

	UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, MeshPath);
	if (Mesh == nullptr)
	{
		return nullptr;
	}

	UStaticMeshComponent* Piece = NewObject<UStaticMeshComponent>(Owner);
	Piece->SetupAttachment(Parent);
	Piece->SetStaticMesh(Mesh);
	Piece->SetRelativeLocation(Location);
	Piece->SetRelativeRotation(Rotation);
	Piece->SetRelativeScale3D(Scale);
	Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Piece->RegisterComponent();

	if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, Owner))
		{
			Mid->SetVectorParameterValue(TEXT("Color"), Color);
			Mid->SetVectorParameterValue(TEXT("BaseColor"), Color);
			Piece->SetMaterial(0, Mid);
		}
	}
	return Piece;
}

void WarriorKingsBlades::BuildAda(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces)
{
	const FLinearColor DarkMetal(0.12f, 0.11f, 0.10f);
	const FLinearColor Edge(0.28f, 0.26f, 0.24f);
	const FLinearColor Grip(0.18f, 0.12f, 0.08f);

	// Long dark shaft, broad flared hook at the tip, and a round guard.
	if (UStaticMeshComponent* Shaft = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(0.0f, 0.0f, 40.0f), FRotator::ZeroRotator, FVector(0.08f, 0.05f, 0.95f), DarkMetal))
	{
		OutPieces.Add(Shaft);
	}
	if (UStaticMeshComponent* Flare = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(18.0f, 0.0f, 92.0f), FRotator(0.0f, 0.0f, -28.0f), FVector(0.42f, 0.06f, 0.22f), Edge))
	{
		OutPieces.Add(Flare);
	}
	if (UStaticMeshComponent* Hook = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(34.0f, 0.0f, 78.0f), FRotator(0.0f, 0.0f, -62.0f), FVector(0.22f, 0.05f, 0.10f), DarkMetal))
	{
		OutPieces.Add(Hook);
	}
	if (UStaticMeshComponent* Guard = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"), FVector(0.0f, 0.0f, -8.0f), FRotator::ZeroRotator, FVector(0.28f, 0.28f, 0.04f), Edge))
	{
		OutPieces.Add(Guard);
	}
	if (UStaticMeshComponent* Handle = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"), FVector(0.0f, 0.0f, -28.0f), FRotator::ZeroRotator, FVector(0.07f, 0.07f, 0.28f), Grip))
	{
		OutPieces.Add(Handle);
	}
}

void WarriorKingsBlades::BuildEben(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces)
{
	const FLinearColor Leaf(0.34f, 0.26f, 0.16f);
	const FLinearColor Ridge(0.55f, 0.42f, 0.22f);
	const FLinearColor Lattice(0.22f, 0.18f, 0.12f);
	const FLinearColor Gold(0.72f, 0.55f, 0.18f);
	const FLinearColor Ring(0.45f, 0.38f, 0.22f);

	if (UStaticMeshComponent* Blade = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(0.0f, 0.0f, 55.0f), FRotator::ZeroRotator, FVector(0.18f, 0.55f, 0.85f), Leaf))
	{
		OutPieces.Add(Blade);
	}
	if (UStaticMeshComponent* Center = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(0.0f, 0.0f, 55.0f), FRotator::ZeroRotator, FVector(0.04f, 0.06f, 0.78f), Ridge))
	{
		OutPieces.Add(Center);
	}

	// Openwork suggestion: small lattice blocks along the leaf edge and four panels.
	for (int32 Index = 0; Index < 8; ++Index)
	{
		const float Side = (Index < 4) ? -1.0f : 1.0f;
		const float Height = 28.0f + static_cast<float>(Index % 4) * 16.0f;
		if (UStaticMeshComponent* Bit = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(0.0f, Side * 22.0f, Height), FRotator::ZeroRotator, FVector(0.03f, 0.05f, 0.05f), Lattice))
		{
			OutPieces.Add(Bit);
		}
	}
	if (UStaticMeshComponent* PanelA = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, -10.0f, 48.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelA);
	}
	if (UStaticMeshComponent* PanelB = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, 10.0f, 48.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelB);
	}
	if (UStaticMeshComponent* PanelC = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, -10.0f, 68.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelC);
	}
	if (UStaticMeshComponent* PanelD = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, 10.0f, 68.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelD);
	}

	if (UStaticMeshComponent* Grip = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"), FVector(0.0f, 0.0f, 4.0f), FRotator::ZeroRotator, FVector(0.07f, 0.07f, 0.28f), Gold))
	{
		OutPieces.Add(Grip);
	}

	// Large ring at the end of the handle, set across the blade.
	for (int32 Index = 0; Index < 10; ++Index)
	{
		const float Angle = (static_cast<float>(Index) / 10.0f) * 2.0f * PI;
		const FVector Location(FMath::Cos(Angle) * 16.0f, 0.0f, -22.0f + FMath::Sin(Angle) * 16.0f);
		if (UStaticMeshComponent* Bit = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), Location, FRotator(0.0f, 0.0f, FMath::RadiansToDegrees(Angle)), FVector(0.05f, 0.04f, 0.10f), Ring))
		{
			OutPieces.Add(Bit);
		}
	}
}

namespace
{
	FString FindRuntimeFile(const TCHAR* FileName)
	{
		const FString Relative = FString(TEXT("WarriorKings/Runtime")) / FileName;
		const TArray<FString> Roots = {
			FPaths::ProjectContentDir(),
			FPaths::ProjectDir() / TEXT("Content"),
			FPaths::LaunchDir() / TEXT("Lyra/Content"),
			FPaths::LaunchDir() / TEXT("Content")
		};
		for (const FString& Root : Roots)
		{
			const FString Candidate = Root / Relative;
			if (FPaths::FileExists(Candidate))
			{
				return Candidate;
			}
		}
		return FString();
	}

	bool ParseObjIndex(const FString& Token, int32 Count, int32& OutIndex)
	{
		if (Token.IsEmpty())
		{
			return false;
		}
		const int32 Raw = FCString::Atoi(*Token);
		OutIndex = Raw < 0 ? Count + Raw : Raw - 1;
		return OutIndex >= 0 && OutIndex < Count;
	}
}

UProceduralMeshComponent* WarriorKingsBlades::AttachEben(AActor* Owner, USceneComponent* Parent, const FVector& RelativeLocation, const FRotator& RelativeRotation, float Scale)
{
	if (Owner == nullptr || Parent == nullptr)
	{
		return nullptr;
	}

	const FString ObjPath = FindRuntimeFile(TEXT("Eben.obj"));
	TArray<FString> Lines;
	if (ObjPath.IsEmpty() || !FFileHelper::LoadFileToStringArray(Lines, *ObjPath))
	{
		return nullptr;
	}

	TArray<FVector> Positions;
	TArray<FVector2D> TexCoords;
	TArray<FVector> SourceNormals;
	TArray<FVector> Vertices;
	TArray<FVector> Normals;
	TArray<FVector2D> UVs;
	TArray<int32> Triangles;

	for (const FString& Line : Lines)
	{
		if (Line.StartsWith(TEXT("v ")))
		{
			TArray<FString> Parts;
			Line.ParseIntoArrayWS(Parts);
			if (Parts.Num() >= 4)
			{
				// OBJ length runs up Y. Unreal uses Z up and the opposite Y axis.
				const float X = FCString::Atof(*Parts[1]);
				const float Y = FCString::Atof(*Parts[2]);
				const float Z = FCString::Atof(*Parts[3]);
				Positions.Add(FVector(X, -Z, Y) * 100.0f);
			}
		}
		else if (Line.StartsWith(TEXT("vt ")))
		{
			TArray<FString> Parts;
			Line.ParseIntoArrayWS(Parts);
			if (Parts.Num() >= 3)
			{
				TexCoords.Add(FVector2D(FCString::Atof(*Parts[1]), 1.0f - FCString::Atof(*Parts[2])));
			}
		}
		else if (Line.StartsWith(TEXT("vn ")))
		{
			TArray<FString> Parts;
			Line.ParseIntoArrayWS(Parts);
			if (Parts.Num() >= 4)
			{
				const float X = FCString::Atof(*Parts[1]);
				const float Y = FCString::Atof(*Parts[2]);
				const float Z = FCString::Atof(*Parts[3]);
				SourceNormals.Add(FVector(X, -Z, Y).GetSafeNormal());
			}
		}
		else if (Line.StartsWith(TEXT("f ")))
		{
			TArray<FString> Parts;
			Line.ParseIntoArrayWS(Parts);
			TArray<int32> CornerIds;
			for (int32 PartIndex = 1; PartIndex < Parts.Num(); ++PartIndex)
			{
				TArray<FString> Ids;
				Parts[PartIndex].ParseIntoArray(Ids, TEXT("/"), false);
				int32 PositionIndex = INDEX_NONE;
				int32 UvIndex = INDEX_NONE;
				int32 NormalIndex = INDEX_NONE;
				if (Ids.Num() < 1 || !ParseObjIndex(Ids[0], Positions.Num(), PositionIndex))
				{
					continue;
				}
				if (Ids.Num() > 1)
				{
					ParseObjIndex(Ids[1], TexCoords.Num(), UvIndex);
				}
				if (Ids.Num() > 2)
				{
					ParseObjIndex(Ids[2], SourceNormals.Num(), NormalIndex);
				}
				CornerIds.Add(Vertices.Num());
				Vertices.Add(Positions[PositionIndex]);
				UVs.Add(TexCoords.IsValidIndex(UvIndex) ? TexCoords[UvIndex] : FVector2D::ZeroVector);
				Normals.Add(SourceNormals.IsValidIndex(NormalIndex) ? SourceNormals[NormalIndex] : FVector::UpVector);
			}
			for (int32 Corner = 1; Corner + 1 < CornerIds.Num(); ++Corner)
			{
				Triangles.Add(CornerIds[0]);
				Triangles.Add(CornerIds[Corner]);
				Triangles.Add(CornerIds[Corner + 1]);
			}
		}
	}

	if (Vertices.Num() < 3 || Triangles.Num() < 3)
	{
		return nullptr;
	}

	if (SourceNormals.Num() == 0)
	{
		for (FVector& Normal : Normals)
		{
			Normal = FVector::ZeroVector;
		}
		for (int32 Index = 0; Index + 2 < Triangles.Num(); Index += 3)
		{
			const FVector Face = FVector::CrossProduct(
				Vertices[Triangles[Index + 1]] - Vertices[Triangles[Index]],
				Vertices[Triangles[Index + 2]] - Vertices[Triangles[Index]]).GetSafeNormal();
			Normals[Triangles[Index]] += Face;
			Normals[Triangles[Index + 1]] += Face;
			Normals[Triangles[Index + 2]] += Face;
		}
		for (FVector& Normal : Normals)
		{
			Normal = Normal.GetSafeNormal();
		}
	}

	UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(Owner);
	Mesh->SetupAttachment(Parent);
	Mesh->SetRelativeLocation(RelativeLocation);
	Mesh->SetRelativeRotation(RelativeRotation);
	Mesh->SetRelativeScale3D(FVector(Scale));
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->RegisterComponent();

	TArray<FLinearColor> Colors;
	TArray<FProcMeshTangent> Tangents;
	Colors.Init(FLinearColor::White, Vertices.Num());
	Mesh->CreateMeshSection_LinearColor(0, Vertices, Triangles, Normals, UVs, Colors, Tangents, false);

	const FString TexturePath = FindRuntimeFile(TEXT("Eben.png"));
	UTexture2D* Texture = TexturePath.IsEmpty() ? nullptr : FImageUtils::ImportFileAsTexture2D(TexturePath);
	UMaterialInterface* WeaponMaterial = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Weapons/Generic/Materials/M_Weapon.M_Weapon"));
	if (Texture != nullptr && WeaponMaterial != nullptr)
	{
		Texture->SRGB = true;
		Texture->UpdateResource();
		Texture->AddToRoot();
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(WeaponMaterial, Owner))
		{
			Mid->SetTextureParameterValue(TEXT("Albedo"), Texture);
			Mid->SetTextureParameterValue(TEXT("BaseColor"), Texture);
			Mesh->SetMaterial(0, Mid);
		}
	}
	else if (UMaterialInterface* Fallback = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Fallback, Owner))
		{
			Mid->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.45f, 0.32f, 0.16f));
			Mesh->SetMaterial(0, Mid);
		}
	}
	return Mesh;
}
